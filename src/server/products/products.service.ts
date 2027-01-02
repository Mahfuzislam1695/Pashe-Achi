import { randomUUID } from 'node:crypto'

import { Injectable, Logger, StreamableFile } from '@nestjs/common'
import {
  type AdminProductDto,
  API_PREFIX,
  type AuditChange,
  type CategoryProductsDto,
  LIST_SERVICES,
  type ListProductsQuery,
  type ListService,
  type LpgProductsDto,
  type PagedList,
  type ProductCategoryDto,
  type ProductDto,
  type ProductInput,
  type ProductSearchQuery,
  type ProductStatsDto,
  type ProductStatsQuery,
  type ProductVariantDto,
  SERVICE_LABELS,
  type ServiceId,
  type UpdateProductInput,
} from '@/shared'

import type { AuditActor } from '../audit/actor'
import { AuditService } from '../audit/audit.service'
import { diffChanges } from '../audit/diff'
import { AppException } from '../common/app.exception'
import { offsetArgs, toPaged } from '../common/pagination'
import { type HomeCategory, Prisma, type Product, type ProductVariant } from '../generated/prisma/client'
import { toHomeCategoryDto } from '../home/home.service'
import { PrismaService } from '../prisma/prisma.service'
import { checkImage } from '../uploads/image-file'
import { StorageService } from '../uploads/storage.service'
import { variantsText } from './variants-text'

const FIELDS = ['nameBn', 'nameEn', 'lpgKind', 'quantity', 'company', 'category', 'keywords', 'isActive', 'sortOrder'] as const satisfies readonly (keyof Product)[]

/** How many suggestions an item box shows. */
const SUGGESTIONS = 8
/** More than any category page should hold; a guard, not a page size. */
const CATEGORY_LIMIT = 500

/** A product with its varieties in order, as customers get it. */
type ProductWithVariants = Product & { variants: ProductVariant[] }
/** …and its category's names, as the admin panel shows it. */
type ProductRow = ProductWithVariants & { homeCategory: Pick<HomeCategory, 'nameBn' | 'nameEn'> | null }
const WITH_VARIANTS = { variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } } as const satisfies Prisma.ProductInclude
const WITH_CATEGORY = { ...WITH_VARIANTS, homeCategory: { select: { nameBn: true, nameEn: true } } } as const satisfies Prisma.ProductInclude
const IN_ORDER = [{ sortOrder: 'asc' }, { nameBn: 'asc' }, { id: 'asc' }] as const
const TILE_ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as const

const blankToNull = (value: string | null | undefined) => value?.trim() || null

/** The picture's path on this origin, versioned so a replaced one is never cached. */
const productImage = (product: Product) => (product.imageKey ? `/${API_PREFIX}/products/${product.id}/image?v=${product.imageUpdatedAt?.getTime() ?? 0}` : null)

const toVariantDto = (variant: ProductVariant): ProductVariantDto => ({ variety: variant.variety, price: variant.price })
/** A bazar variety with its পাইকারি price, which customers see only while the product is sold so. */
const toBazarVariantDto = (variant: ProductVariant, wholesale: boolean): ProductVariantDto => ({ ...toVariantDto(variant), wholesalePrice: wholesale ? variant.wholesalePrice : null })
/** An LPG gas's size, with the price of a new cylinder of it. */
const toGasSizeDto = (variant: ProductVariant): ProductVariantDto => ({ ...toVariantDto(variant), cylinderPrice: variant.cylinderPrice })

export const toProductDto = (product: ProductWithVariants): ProductDto => {
  const variants = product.variants.map(variant =>
    product.service === 'bazar' ? toBazarVariantDto(variant, product.wholesale) : product.lpgKind === 'GAS' ? toGasSizeDto(variant) : toVariantDto(variant),
  )
  return {
    id: product.id,
    service: product.service as ListService,
    name: { bn: product.nameBn, en: product.nameEn || product.nameBn },
    quantity: product.quantity,
    // The first variety's, for app 1.0.x, which knows one variety and one price.
    variety: variants[0]?.variety ?? null,
    company: product.company,
    category: product.category,
    price: variants[0]?.price ?? null,
    variants,
    lpgKind: product.lpgKind,
    imageUrl: productImage(product),
  }
}

const toAdminProductDto = (product: ProductRow): AdminProductDto => ({
  ...toProductDto(product),
  // Staff see the পাইকারি prices of a product switched to খুচরা only too, so switching it back keeps them.
  ...(product.service === 'bazar' ? { variants: product.variants.map(variant => toBazarVariantDto(variant, true)) } : {}),
  nameBn: product.nameBn,
  nameEn: product.nameEn,
  keywords: product.keywords,
  homeCategoryId: product.homeCategoryId,
  homeCategoryName: product.homeCategory ? { bn: product.homeCategory.nameBn, en: product.homeCategory.nameEn || product.homeCategory.nameBn } : null,
  wholesale: product.wholesale,
  uploaded: !!product.imageKey,
  isActive: product.isActive,
  sortOrder: product.sortOrder,
  createdAt: product.createdAt.toISOString(),
  updatedAt: product.updatedAt.toISOString(),
})

/** "Fresh market: আলু": the history log's name for a product. */
const productLabel = (product: Pick<Product, 'service' | 'nameBn'>) => `${SERVICE_LABELS[product.service].en}: ${product.nameBn}`

/** The varieties' change, as one history field, when the list (names, prices or order) changed. */
function variantsChange(before: ProductWithVariants | null, after: ProductWithVariants): AuditChange[] {
  const from = before ? variantsText(before.variants) : null
  const to = variantsText(after.variants)
  return from === to ? [] : [{ field: 'variants', from, to }]
}

/** The category as the history log shows it: by name, never by id. */
function categoryChange(before: ProductRow | null, after: ProductRow): AuditChange[] {
  if ((before?.homeCategoryId ?? null) === after.homeCategoryId) return []
  return [{ field: 'homeCategory', from: before?.homeCategory?.nameBn ?? null, to: after.homeCategory?.nameBn ?? null }]
}

/** Whether it is sold পাইকারি too, when that changed (a new product that isn't says nothing). */
function wholesaleChange(before: Product | null, after: Product): AuditChange[] {
  const from = before?.wholesale ?? false
  return from === after.wholesale ? [] : [{ field: 'wholesale', from, to: after.wholesale }]
}

/** Either name or the other spellings contain the words, ignoring case. */
const matching = (q: string | undefined): Prisma.ProductWhereInput =>
  q
    ? {
        OR: [
          { nameBn: { contains: q, mode: 'insensitive' } },
          { nameEn: { contains: q, mode: 'insensitive' } },
          { keywords: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {}

const productWhere = (query: ProductStatsQuery): Prisma.ProductWhereInput => ({
  service: { in: [...LIST_SERVICES] },
  ...matching(query.q),
  ...(query.active ? { isActive: query.active === 'true' } : {}),
  // Only bazar has the two kinds, so "only খুচরা" leaves the other services out.
  ...(query.wholesale ? { AND: [{ service: 'bazar', wholesale: query.wholesale === 'true' }] } : {}),
})

/** The list's category filter: a tile's bazar products, or (`none`) the bazar products in no tile. */
const categoryWhere = (category: string | undefined): Prisma.ProductWhereInput =>
  category ? { service: 'bazar', homeCategoryId: category === 'none' ? null : category } : {}

/**
 * How well a product matches what the customer typed: a name that starts with it first, then a
 * spelling that does ("alu" for আলু), then the rest.
 */
function rank(product: Product, q: string) {
  const needle = q.toLocaleLowerCase()
  const starts = (text: string | null) => !!text && text.toLocaleLowerCase().startsWith(needle)
  if (starts(product.nameBn) || starts(product.nameEn)) return 0
  if ((product.keywords ?? '').split(',').some(word => starts(word.trim()))) return 1
  return 2
}

/** The fields a write sets, blanks stored as null. */
const productData = (input: UpdateProductInput) => ({
  ...(input.nameBn !== undefined ? { nameBn: input.nameBn } : {}),
  ...(input.nameEn !== undefined ? { nameEn: blankToNull(input.nameEn) } : {}),
  ...(input.lpgKind !== undefined ? { lpgKind: input.lpgKind } : {}),
  ...(input.quantity !== undefined ? { quantity: blankToNull(input.quantity) } : {}),
  ...(input.company !== undefined ? { company: blankToNull(input.company) } : {}),
  ...(input.category !== undefined ? { category: blankToNull(input.category) } : {}),
  ...(input.keywords !== undefined ? { keywords: blankToNull(input.keywords) } : {}),
  ...(input.homeCategoryId !== undefined ? { homeCategoryId: input.homeCategoryId } : {}),
  ...(input.wholesale !== undefined ? { wholesale: input.wholesale } : {}),
  ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
})

/** The varieties a write sends, in the order sent; a blank variety is stored as null. */
const variantRows = (variants: NonNullable<UpdateProductInput['variants']>) =>
  variants.map((variant, position) => ({ position, variety: blankToNull(variant.variety), price: variant.price ?? null, wholesalePrice: variant.wholesalePrice ?? null, cylinderPrice: variant.cylinderPrice ?? null }))

/** A second product with the same Bangla name in the service (the unique index). */
const isNameTaken = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
/** The category was deleted between the check and the write (the foreign key). */
const isCategoryGone = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003'

const imageKey = (ext: string, now: Date) => `products/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`

type Tx = Prisma.TransactionClient

/**
 * Products: what the LPG form sells, what the bazar and medicine lists suggest as the customer types, and (bazar) what a Home
 * category's page lists, with an optional picture. Staff set them up on /admin/products (Catalog's
 * permissions); every change writes a history entry. A bazar product's varieties may have prices, one খুচরা and one পাইকারি,
 * which start an order line's price (orders.service.ts productRates); staff confirm it in the quote. An
 * LPG product's sizes have exact prices, which are what the order is billed (orders.service.ts createLpg).
 */
@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /** Up to eight active products of the service matching what the customer typed, best matches first; on a পাইকারি list, only those also sold পাইকারি. */
  async search(query: ProductSearchQuery): Promise<ProductDto[]> {
    const rows = await this.prisma.product.findMany({
      where: { service: query.service, isActive: true, ...(query.wholesale === 'true' ? { wholesale: true } : {}), ...matching(query.q) },
      include: WITH_VARIANTS,
      orderBy: [...IN_ORDER],
      take: 50,
    })
    return rows
      .map((row, index) => ({ row, index, rank: rank(row, query.q) }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .slice(0, SUGGESTIONS)
      .map(({ row }) => toProductDto(row))
  }

  /** A Home category's page: the tile and its active bazar products (`wholesale`: those also sold পাইকারি), in staff's order. A tile that is off is not found. */
  async category(id: string, wholesale: boolean): Promise<CategoryProductsDto> {
    const category = await this.prisma.homeCategory.findFirst({ where: { id, isActive: true } })
    if (!category) throw AppException.notFound()
    const products = await this.prisma.product.findMany({
      where: { homeCategoryId: id, service: 'bazar', isActive: true },
      include: WITH_VARIANTS,
      orderBy: [...IN_ORDER],
      take: CATEGORY_LIMIT,
    })
    const bulk = products.filter(product => product.wholesale)
    return { category: toHomeCategoryDto(category, { all: products.length, wholesale: bulk.length }), products: (wholesale ? bulk : products).map(toProductDto) }
  }

  /** Everything the LPG form sells, in staff's order: one indexed query for the products and one for all their sizes. */
  async lpg(): Promise<LpgProductsDto> {
    const rows = await this.prisma.product.findMany({ where: { service: 'lpg', isActive: true }, include: WITH_VARIANTS, orderBy: [...IN_ORDER], take: CATEGORY_LIMIT })
    const products = rows.map(row => ({ ...toProductDto(row), keywords: row.keywords }))
    return { gas: products.filter(product => product.lpgKind === 'GAS'), accessories: products.filter(product => product.lpgKind === 'ACCESSORY') }
  }

  /** Every Home category tile with its bazar products (on or off), for the product form and the list filter. */
  async categories(): Promise<ProductCategoryDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.homeCategory.findMany({ orderBy: [...TILE_ORDER] }),
      this.prisma.product.groupBy({ by: ['homeCategoryId'], where: { service: 'bazar', homeCategoryId: { not: null } }, _count: { _all: true } }),
    ])
    const byId = new Map(counts.map(count => [count.homeCategoryId, count._count._all]))
    return rows.map(row => ({ id: row.id, name: { bn: row.nameBn, en: row.nameEn || row.nameBn }, isActive: row.isActive, productCount: byId.get(row.id) ?? 0 }))
  }

  /** The admin panel's products in numbered pages, in the order customers see them. */
  async list(query: ListProductsQuery): Promise<PagedList<AdminProductDto>> {
    const where: Prisma.ProductWhereInput = { AND: [productWhere(query), query.service ? { service: query.service } : {}, categoryWhere(query.category)] }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({ where, include: WITH_CATEGORY, orderBy: [{ service: 'asc' }, ...IN_ORDER], ...offsetArgs(query.page, query.limit) }),
      this.prisma.product.count({ where }),
    ])
    return toPaged(rows, total, query, toAdminProductDto)
  }

  /** How many products the search matches in each service (the tabs' counts). */
  async stats(query: ProductStatsQuery): Promise<ProductStatsDto> {
    const where = productWhere(query)
    const counts = await this.prisma.$transaction(LIST_SERVICES.map(service => this.prisma.product.count({ where: { AND: [where, { service }] } })))
    const byService = Object.fromEntries(LIST_SERVICES.map((service, index) => [service, counts[index] ?? 0])) as Record<ListService, number>
    return { total: counts.reduce((sum, count) => sum + count, 0), byService }
  }

  async create(input: ProductInput, actor: AuditActor): Promise<AdminProductDto> {
    return this.write(async tx => {
      checkVariants(input.service, input.variants)
      checkLpgKind(input.service, input.lpgKind, true)
      checkWholesale(input.service, input.wholesale)
      await checkCategory(tx, input.service, input.homeCategoryId)
      const created = await tx.product.create({ data: { service: input.service, nameBn: input.nameBn, ...productData(input), ...(input.variants ? { variants: { create: variantRows(input.variants) } } : {}) }, include: WITH_CATEGORY })
      checkSizes(created)
      await this.audit.record({
        action: 'PRODUCT_CREATED',
        actor,
        entity: { type: 'PRODUCT', id: created.id, label: productLabel(created) },
        changes: [...diffChanges(null, created, FIELDS), ...variantsChange(null, created), ...categoryChange(null, created), ...wholesaleChange(null, created)],
        meta: { service: created.service },
      }, tx)
      return created
    })
  }

  async update(id: string, input: UpdateProductInput, actor: AuditActor): Promise<AdminProductDto> {
    return this.write(async tx => {
      // Waits for LPG orders being placed at the old prices (they hold it FOR SHARE), and makes later ones wait for the new.
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${id} FOR UPDATE`
      const before = await tx.product.findUnique({ where: { id }, include: WITH_CATEGORY })
      if (!before) throw AppException.notFound()
      checkVariants(before.service, input.variants)
      checkLpgKind(before.service, input.lpgKind, false)
      checkWholesale(before.service, input.wholesale)
      await checkCategory(tx, before.service, input.homeCategoryId)
      const updated = await tx.product.update({
        where: { id },
        data: {
          ...productData(input),
          // Sent varieties replace the old ones.
          ...(input.variants ? { variants: { deleteMany: {}, create: variantRows(input.variants) } } : {}),
        },
        include: WITH_CATEGORY,
      })
      checkSizes(updated)
      const changes = [...diffChanges(before, updated, FIELDS), ...variantsChange(before, updated), ...categoryChange(before, updated), ...wholesaleChange(before, updated)]
      if (changes.length) {
        await this.audit.record({ action: 'PRODUCT_UPDATED', actor, entity: { type: 'PRODUCT', id, label: productLabel(updated) }, changes, meta: { service: updated.service } }, tx)
      }
      return updated
    })
  }

  /** Deletes the product, then its picture. */
  async remove(id: string, actor: AuditActor): Promise<void> {
    const imageKey = await this.prisma.$transaction(async tx => {
      const product = await tx.product.findUnique({ where: { id } })
      if (!product) throw AppException.notFound()
      await tx.product.delete({ where: { id } })
      await this.audit.record({ action: 'PRODUCT_DELETED', actor, entity: { type: 'PRODUCT', id, label: productLabel(product) }, meta: { service: product.service } }, tx)
      return product.imageKey
    })
    if (imageKey) await this.removeFile(imageKey)
  }

  /** Adds or replaces the picture: JPG, PNG or WebP, up to 5 MB. */
  async setImage(id: string, upload: Express.Multer.File | undefined, actor: AuditActor): Promise<AdminProductDto> {
    const { file, type } = checkImage(upload, 'image.invalid')
    const before = await this.prisma.product.findUnique({ where: { id } })
    if (!before) throw AppException.notFound()
    const now = new Date()
    const key = imageKey(type.ext, now)
    await this.storage.save(key, file.buffer)
    let updated: ProductRow
    try {
      updated = await this.prisma.$transaction(async tx => {
        const row = await tx.product.update({ where: { id }, data: { imageKey: key, imageMime: type.mime, imageSize: file.size, imageUpdatedAt: now }, include: WITH_CATEGORY })
        await this.audit.record({
          action: 'PRODUCT_UPDATED',
          actor,
          entity: { type: 'PRODUCT', id, label: productLabel(row) },
          changes: [{ field: 'image', from: null, to: before.imageKey ? 'replaced' : 'added' }],
          meta: { service: row.service },
        }, tx)
        return row
      })
    } catch (error) {
      await this.removeFile(key)
      throw error
    }
    if (before.imageKey) await this.removeFile(before.imageKey)
    return toAdminProductDto(updated)
  }

  /** Removes the picture; the product shows as a tile in its category's colour again. */
  async removeImage(id: string, actor: AuditActor): Promise<AdminProductDto> {
    const before = await this.prisma.product.findUnique({ where: { id }, include: WITH_CATEGORY })
    if (!before) throw AppException.notFound()
    if (!before.imageKey) return toAdminProductDto(before)
    const updated = await this.prisma.$transaction(async tx => {
      const row = await tx.product.update({ where: { id }, data: { imageKey: null, imageMime: null, imageSize: null, imageUpdatedAt: new Date() }, include: WITH_CATEGORY })
      await this.audit.record({
        action: 'PRODUCT_UPDATED',
        actor,
        entity: { type: 'PRODUCT', id, label: productLabel(row) },
        changes: [{ field: 'image', from: null, to: 'removed' }],
        meta: { service: row.service },
      }, tx)
      return row
    })
    await this.removeFile(before.imageKey)
    return toAdminProductDto(updated)
  }

  /** A product's picture, for anyone (like the home page's). */
  async openImage(id: string): Promise<StreamableFile> {
    const product = await this.prisma.product.findUnique({ where: { id }, select: { imageKey: true, imageMime: true, imageSize: true } })
    if (!product?.imageKey || !product.imageMime) throw AppException.notFound()
    const stream = await this.storage.open(product.imageKey)
    if (!stream) throw AppException.notFound()
    return new StreamableFile(stream, { type: product.imageMime, length: product.imageSize ?? undefined, disposition: 'inline' })
  }

  /** Runs a create or update, turning the unique name and a vanished category into their messages. */
  private async write(run: (tx: Tx) => Promise<ProductRow>): Promise<AdminProductDto> {
    try {
      return toAdminProductDto(await this.prisma.$transaction(run))
    } catch (error) {
      if (isNameTaken(error)) throw AppException.conflict('product.name_taken')
      if (isCategoryGone(error)) throw AppException.badRequest('product.category_missing')
      throw error
    }
  }

  private async removeFile(key: string) {
    try {
      await this.storage.remove(key)
    } catch (error) {
      this.logger.warn(`Could not delete product picture ${key}: ${String(error)}`)
    }
  }
}

/** Varieties and their prices are for bazar (the দর box) and LPG (the sizes); medicine lines are always priced by staff. Only bazar has পাইকারি prices. */
function checkVariants(service: ServiceId, variants: UpdateProductInput['variants']) {
  if (variants?.length && service !== 'bazar' && service !== 'lpg') throw AppException.badRequest('field.invalid')
  if (service !== 'bazar' && variants?.some(variant => variant.wholesalePrice)) throw AppException.badRequest('field.invalid')
}

/** Every LPG product is a gas refill or an accessory, and nothing else is (the database checks it too). */
function checkLpgKind(service: ServiceId, lpgKind: UpdateProductInput['lpgKind'], creating: boolean) {
  if (service === 'lpg' ? creating && !lpgKind : lpgKind !== undefined) throw AppException.badRequest('field.invalid')
}

/** Only bazar is sold পাইকারি too (the database checks it as well). */
function checkWholesale(service: ServiceId, wholesale: boolean | undefined) {
  if (wholesale && service !== 'bazar') throw AppException.badRequest('field.invalid')
}

/**
 * Only an LPG gas's sizes come as a new cylinder too. LPG is billed at these prices with no quote, so a
 * product can be on only while every size has one (a new cylinder's may be missing: it isn't sold then).
 */
function checkSizes(product: ProductWithVariants) {
  if (product.lpgKind !== 'GAS' && product.variants.some(variant => variant.cylinderPrice !== null)) throw AppException.badRequest('field.invalid')
  if (product.service !== 'lpg' || !product.isActive) return
  if (!product.variants.length || product.variants.some(variant => !variant.price)) throw AppException.badRequest('product.price_required')
}

/** A category is for bazar products only, and must exist. */
async function checkCategory(tx: Tx, service: ServiceId, homeCategoryId: string | null | undefined) {
  if (homeCategoryId === undefined || homeCategoryId === null) return
  if (service !== 'bazar') throw AppException.badRequest('field.invalid')
  const category = await tx.homeCategory.findUnique({ where: { id: homeCategoryId }, select: { id: true } })
  if (!category) throw AppException.badRequest('product.category_missing')
}
