/**
 * The real LPG price list, for `npm run db:seed:lpg` (the live site too): the gas companies sold in
 * Bangladesh with their cylinder sizes, each size's refill and new-cylinder price, the regulator and
 * the pipe. It touches nothing but LPG products, in one transaction, with history entries.
 *
 * It only fills what is empty, so it never changes a price staff typed, and it sets a product up once
 * (its history entries say so): run again, it leaves alone everything staff changed or deleted since.
 *
 * Prices are whole taka, checked in December 2026. Staff keep them up to date on /admin/products; BERC
 * announces a new refill rate every month.
 */
import { lpgNameKey, SERVICE_LABELS, varietyKey } from '@/shared'

import { SYSTEM_ACTOR } from '../src/server/audit/actor'
import type { AuditEntry } from '../src/server/audit/audit.mapper'
import type { LpgKind, Prisma } from '../src/server/generated/prisma/client'
import { variantsText } from '../src/server/products/variants-text'

/** A cylinder's refill at BERC's December 2026 rate (৳177.92 a kg, set on 12 kg = ৳2135). */
const REFILL = { 5.5: 979, 12: 2135, 15: 2669, 20: 3558, 22: 3914, 25: 4448, 30: 5338, 33: 5871, 35: 6227, 45: 8006 }
type Kg = keyof typeof REFILL
/** What a new cylinder costs beyond its gas: Omera's own shop prices, used for every company. 15, 20, 22, 30 and 33 kg are worked out between them. */
const CYLINDER: Record<Kg, number> = { 5.5: 1000, 12: 1400, 15: 1600, 20: 1950, 22: 2100, 25: 2300, 30: 2400, 33: 2450, 35: 2500, 45: 3300 }

type Company = { id: string; nameBn: string; nameEn: string; /** Other spellings customers may type. */ keywords?: string; sizes: Kg[]; /** The client's own refill prices, in place of BERC's. */ refill?: Partial<Record<Kg, number>> }
const COMPANIES: Company[] = [
  { id: 'lpg_igas', nameBn: 'আই গ্যাস', nameEn: 'iGas', keywords: 'igas, i gas', sizes: [12, 25], refill: { 12: 2250, 25: 4600 } },
  { id: 'lpg_jamuna', nameBn: 'যমুনা গ্যাস', nameEn: 'Jamuna Gas', keywords: 'jamuna, jomuna', sizes: [5.5, 12, 15, 35, 45], refill: { 12: 2320 } },
  { id: 'lpg_omera', nameBn: 'ওমেরা', nameEn: 'Omera', keywords: 'omera, omira, ওমেরা গ্যাস', sizes: [5.5, 12, 25, 35, 45] },
  { id: 'lpg_bashundhara', nameBn: 'বসুন্ধরা', nameEn: 'Bashundhara', keywords: 'boshundhora, basundhara, bosundhora', sizes: [12, 30] },
  { id: 'lpg_beximco', nameBn: 'বেক্সিমকো', nameEn: 'Beximco', keywords: 'beximko, bexim', sizes: [12, 22] },
  { id: 'lpg_fresh', nameBn: 'ফ্রেশ', nameEn: 'Fresh', keywords: 'meghna fresh, মেঘনা ফ্রেশ', sizes: [12, 35, 45] },
  { id: 'lpg_jmi', nameBn: 'জেএমআই', nameEn: 'JMI', sizes: [12, 35, 45] },
  { id: 'lpg_bm', nameBn: 'বিএম', nameEn: 'BM', keywords: 'bm energy', sizes: [12, 20, 45] },
  { id: 'lpg_navana', nameBn: 'নাভানা', nameEn: 'Navana', keywords: 'nabana, nabhana', sizes: [12, 33] },
  { id: 'lpg_petromax', nameBn: 'পেট্রোম্যাক্স', nameEn: 'Petromax', keywords: 'petro max, পেট্রোমেক্স', sizes: [12] },
  { id: 'lpg_total', nameBn: 'টোটাল', nameEn: 'Total', keywords: 'totalgaz, totalenergies, টোটালগ্যাজ', sizes: [12] },
  { id: 'lpg_delta', nameBn: 'ডেল্টা', nameEn: 'Delta', keywords: 'ডেলটা', sizes: [12] },
  { id: 'lpg_uni', nameBn: 'ইউনি গ্যাস', nameEn: 'Uni Gas', keywords: 'unigas', sizes: [12] },
  { id: 'lpg_orion', nameBn: 'ওরিয়ন', nameEn: 'Orion', keywords: 'orian, অরিয়ন', sizes: [12] },
  { id: 'lpg_tmss', nameBn: 'টিএমএসএস', nameEn: 'TMSS', sizes: [12] },
  { id: 'lpg_sena', nameBn: 'সেনা', nameEn: 'Sena', keywords: 'shena, সেনা কল্যাণ', sizes: [12] },
  { id: 'lpg_teer', nameBn: 'তীর', nameEn: 'Teer', keywords: 'tir, city, তির', sizes: [12] },
  { id: 'lpg_euro', nameBn: 'ইউরো', nameEn: 'Euro', keywords: 'eurogas, uro', sizes: [12] },
  { id: 'lpg_green', nameBn: 'গ্রিন', nameEn: 'Green', keywords: 'গ্রীন', sizes: [12] },
  { id: 'lpg_g_gas', nameBn: 'জি গ্যাস', nameEn: 'G Gas', keywords: 'ggas, energypac', sizes: [12] },
  { id: 'lpg_orient', nameBn: 'ওরিয়েন্ট', nameEn: 'Orient', keywords: 'অরিয়েন্ট', sizes: [12] },
  { id: 'lpg_sun', nameBn: 'সান', nameEn: 'Sun', keywords: 'sungas', sizes: [12] },
]

/** Sold beside the gas, at shops' selling prices in December 2026. */
const ACCESSORIES = [
  { id: 'lpg_regulator', nameBn: 'রেগুলেটর', nameEn: 'Regulator', keywords: 'regulator', sizes: [{ variety: '22 mm', price: 385 }] },
  {
    id: 'lpg_pipe',
    nameBn: 'পাইপ',
    nameEn: 'Pipe',
    keywords: 'pipe, hose',
    sizes: [
      { variety: '5 ft', price: 107 },
      { variety: '10 ft', price: 128 },
    ],
  },
]

type Size = { variety: string | null; price: number | null; cylinderPrice: number | null }
type Item = { id: string; lpgKind: LpgKind; nameBn: string; nameEn: string; keywords?: string; sizes: { variety: string; price: number; extra: number | null }[] }

const ITEMS: Item[] = [
  ...COMPANIES.map(({ sizes, refill, ...company }) => ({
    ...company,
    lpgKind: 'GAS' as const,
    sizes: sizes.map(kg => ({ variety: `${kg} kg`, price: refill?.[kg] ?? REFILL[kg], extra: CYLINDER[kg] })),
  })),
  ...ACCESSORIES.map(({ sizes, ...accessory }) => ({ ...accessory, lpgKind: 'ACCESSORY' as const, sizes: sizes.map(size => ({ ...size, extra: null })) })),
]

/** Marks this seed's history entries. */
const META = { service: 'lpg', seed: 'lpg' }

/** A size as it should be: its own prices, and the list's where it has none. A new cylinder costs its refill and the extra. */
function filled(size: Size, known: Item['sizes'][number] | undefined): Size {
  const price = size.price || known?.price || null
  return { ...size, price, cylinderPrice: size.cylinderPrice ?? (price && known?.extra ? price + known.extra : null) }
}

/** Sets up the LPG price list, telling `record` each history entry. Returns what it did. */
export async function seedLpg(tx: Prisma.TransactionClient, record: (entry: AuditEntry) => unknown) {
  // Waits for staff saving a product and customers ordering one, and makes later ones wait.
  await tx.$queryRaw`SELECT id FROM "Product" WHERE service = 'lpg' ORDER BY id FOR UPDATE`
  const rows = await tx.product.findMany({ where: { service: 'lpg' }, include: { variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } } })
  const earlier = await tx.auditLog.findMany({ where: { entityType: 'PRODUCT', actorType: 'SYSTEM', meta: { path: ['seed'], equals: META.seed } }, select: { entityId: true } })
  const done = new Set(earlier.map(entry => entry.entityId))
  const result = { created: 0, updated: 0, untouched: 0 }

  for (const [index, { sizes, ...item }] of ITEMS.entries()) {
    // Staff may have made the company themselves, as "ওমেরা গ্যাস".
    const existing = rows.find(row => row.id === item.id) ?? rows.find(row => [item.nameBn, item.nameEn].some(name => [row.nameBn, row.nameEn ?? ''].map(lpgNameKey).includes(lpgNameKey(name))))
    const priced = !!existing?.variants.some(variant => variant.price)
    // Set up before, by this seed or (an accessory) by staff.
    if (done.has(item.id) || (existing && (done.has(existing.id) || existing.lpgKind !== item.lpgKind || (priced && item.lpgKind === 'ACCESSORY')))) {
      result.untouched++
      continue
    }
    const known = (variety: string | null) => sizes.find(size => varietyKey(size.variety) === varietyKey(variety))
    const kept: Size[] = (existing?.variants ?? []).map(({ variety, price, cylinderPrice }) => filled({ variety, price, cylinderPrice }, known(variety)))
    const added = sizes.filter(size => !kept.some(row => varietyKey(row.variety) === varietyKey(size.variety))).map(size => filled({ variety: size.variety, price: null, cylinderPrice: null }, size))
    // Staff's own order stays; a product nobody has priced yet gets the list's (smallest first, a size that isn't on it last).
    const order = (size: Size) => (sizes.findIndex(other => varietyKey(other.variety) === varietyKey(size.variety)) + 1 || sizes.length + 1)
    const variants = priced ? [...kept, ...added] : [...kept, ...added].sort((a, b) => order(a) - order(b))
    const create = variants.map((variant, position) => ({ position, ...variant }))

    if (!existing) {
      const row = await tx.product.create({ data: { ...item, service: 'lpg', isActive: true, sortOrder: rows.length + index + 1, variants: { create } } })
      const values = { nameBn: item.nameBn, nameEn: item.nameEn, lpgKind: item.lpgKind, ...(item.keywords ? { keywords: item.keywords } : {}), isActive: true, sortOrder: row.sortOrder, variants: variantsText(variants) }
      await record({ action: 'PRODUCT_CREATED', actor: SYSTEM_ACTOR, entity: entityOf(row), changes: Object.entries(values).map(([field, to]) => ({ field, from: null, to })), meta: META })
      result.created++
      continue
    }
    // One that staff priced and switched off stays off, and one with a size still without a price can't go on.
    const isActive = existing.isActive || (!priced && variants.every(variant => variant.price))
    const [from, to] = [variantsText(existing.variants), variantsText(variants)]
    if (from !== to || isActive !== existing.isActive) {
      await tx.product.update({ where: { id: existing.id }, data: { isActive, variants: { deleteMany: {}, create } } })
    }
    const changes = [...(isActive === existing.isActive ? [] : [{ field: 'isActive', from: existing.isActive, to: isActive }]), ...(from === to ? [] : [{ field: 'variants', from, to }])]
    if (!changes.length) {
      result.untouched++
      continue
    }
    await record({ action: 'PRODUCT_UPDATED', actor: SYSTEM_ACTOR, entity: entityOf(existing), changes, meta: META })
    result.updated++
  }
  return result
}

/** The product as the history log names it. */
const entityOf = (product: { id: string; nameBn: string }): AuditEntry['entity'] => ({ type: 'PRODUCT', id: product.id, label: `${SERVICE_LABELS.lpg.en}: ${product.nameBn}` })
