import { z } from 'zod'

import { varietyKey } from '../bazar-price'
import { LIST_SERVICES, LPG_KINDS } from '../enums'
import { amount, optionalText, pageQuery, requiredText } from './common'

// Products: what the bazar and medicine lists suggest as the customer types, and (bazar) what a Home
// category's page lists. Staff set them up on /admin/products. A bazar product has varieties, each
// with an optional price for its usual quantity (and another for buying it পাইকারি): the দর box shows the picked variety's price times
// the amount (bazar-price.ts), and the order line starts from it. Staff still confirm every line in
// the quote. Medicine products have no varieties. LPG products are what the LPG form sells: their
// varieties are the sizes, and those prices are exact, so staff confirm nothing. A gas company's size
// has a refill price and, when it sells one, a new cylinder's.

/** At most this many varieties per product. */
export const MAX_PRODUCT_VARIANTS = 12

/** A price that is left out rather than 0. */
const optionalPrice = amount().min(1, { error: 'field.invalid' }).nullable().optional()

/**
 * A variety and its price (৳) for the product's quantity; a name or a price is needed. A bazar variety may
 * also have a পাইকারি price for the same quantity, and an LPG gas's size the price of a new cylinder with
 * gas (any other product with one of those is `field.invalid`).
 */
export const productVariantSchema = z
  .object({ variety: optionalText(80), price: amount().nullable().optional(), wholesalePrice: optionalPrice, cylinderPrice: optionalPrice })
  .refine(variant => !!variant.variety || (variant.price ?? variant.wholesalePrice ?? null) !== null, { error: 'field.invalid' })

const productVariants = z
  .array(productVariantSchema, { error: 'field.invalid' })
  .max(MAX_PRODUCT_VARIANTS, { error: 'field.invalid' })
  .refine(variants => new Set(variants.map(variant => varietyKey(variant.variety))).size === variants.length, { error: 'product.variety_twice' })

// No defaults here: a partial update must leave out what it doesn't send (Zod 4's partial() keeps defaults).
const productFields = {
  nameBn: requiredText('product.name', 120),
  /** English falls back to the Bangla name. */
  nameEn: optionalText(120),
  /** The usual quantity, filled into an empty quantity box: "1 কেজি", "1 পাতা". A bazar product's prices are for this much. */
  quantity: optionalText(40),
  /** Medicine: the company and category boxes. */
  company: optionalText(80),
  category: optionalText(80),
  /** Other names and spellings the search also matches, e.g. "alu, aloo". Never shown to customers. */
  keywords: optionalText(300),
  /** LPG, required there: a gas refill or an accessory. Any other service with one is `field.invalid`. */
  lpgKind: z.enum(LPG_KINDS, { error: 'field.invalid' }).optional(),
  /** Bazar: the varieties in order (the first is the default), replacing the old ones; [] removes them. LPG: the sizes. A medicine product with any is `field.invalid`. */
  variants: productVariants.optional(),
  /** Bazar: the Home category tile it is listed under; null takes it out of every category. */
  homeCategoryId: z.string({ error: 'field.invalid' }).min(1, { error: 'field.invalid' }).max(64, { error: 'field.invalid' }).nullable().optional(),
  /** Bazar: also sold পাইকারি; every bazar product is sold খুচরা. Left out of a new product, it isn't. Any other service with `true` is `field.invalid`. */
  wholesale: z.boolean({ error: 'field.invalid' }).optional(),
  isActive: z.boolean({ error: 'field.invalid' }),
  sortOrder: z.number({ error: 'field.invalid' }).int({ error: 'field.invalid' }).min(0, { error: 'field.invalid' }).max(100_000, { error: 'field.invalid' }),
}

export const productSchema = z.object({
  service: z.enum(LIST_SERVICES, { error: 'field.invalid' }),
  ...productFields,
  isActive: productFields.isActive.default(true),
  sortOrder: productFields.sortOrder.default(0),
})
export type ProductInput = z.infer<typeof productSchema>

/** Only what is sent changes; the service stays as it was made. */
export const updateProductSchema = z.object(productFields).partial()
export type UpdateProductInput = z.infer<typeof updateProductSchema>

/** `true`: only what is sold পাইকারি. Left out or `false`, everything: all bazar products are sold খুচরা. */
const wholesaleOnly = z.enum(['true', 'false']).optional()

/** GET /products: what the customer has typed in an item box. */
export const productSearchQuerySchema = z.object({
  service: z.enum(LIST_SERVICES),
  q: z.string().trim().min(1).max(80),
  wholesale: wholesaleOnly,
})
export type ProductSearchQuery = z.infer<typeof productSearchQuerySchema>

/** GET /products/categories/:id. */
export const categoryProductsQuerySchema = z.object({ wholesale: wholesaleOnly })
export type CategoryProductsQuery = z.infer<typeof categoryProductsQuerySchema>

const productFilters = {
  /** Either name or the other spellings. */
  q: z.string().trim().max(80).optional(),
  active: z.enum(['true', 'false']).optional(),
  /** Bazar products also sold পাইকারি (`true`), or sold only খুচরা (`false`). */
  wholesale: z.enum(['true', 'false']).optional(),
}

/** GET /admin/products. `category`: a Home category's id, or `none` for the bazar products in none. */
export const listProductsQuerySchema = z.object({ ...pageQuery, ...productFilters, service: z.enum(LIST_SERVICES).optional(), category: z.string().min(1).max(64).optional() })
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>

/** GET /admin/products/stats (the service aside, so every tab gets its count). */
export const productStatsQuerySchema = z.object(productFilters)
export type ProductStatsQuery = z.infer<typeof productStatsQuerySchema>
