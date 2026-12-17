import { bazarLinePrice, type PricedProduct, type ProductDto, type ProductVariantDto } from '@/shared'

// A list row picked from the products keeps what its price needs, as text like every other box (a
// row is a string map, kept in the draft): `productId`, `unit` (the product's quantity, which its
// prices are for) and `variants` (its varieties and prices, as JSON). The দর box and the bill price
// the row from them (`rowPrice`, the same `bazarLinePrice` the API uses), so a new quantity or
// variety reprices it at once. Typing in the item box drops all three: the customer's own item.

type Row = Record<string, string>

/** The hidden keys a picked product puts on its row. */
export const PRODUCT_ROW_KEYS = ['productId', 'unit', 'variants'] as const

/** The hidden keys for a product. */
export const productRowKeys = (product: ProductDto): Record<(typeof PRODUCT_ROW_KEYS)[number], string> => ({
  productId: product.id,
  unit: product.quantity ?? '',
  variants: JSON.stringify(product.variants),
})

/** A row without its product: the keys above, and `price` (round 2's, from a draft made before). */
export function dropProduct(row: Row): Row {
  const next = { ...row }
  for (const key of [...PRODUCT_ROW_KEYS, 'price']) delete next[key]
  return next
}

const toVariant = (value: unknown): ProductVariantDto => {
  const variant = (value ?? {}) as Partial<Record<keyof ProductVariantDto, unknown>>
  return { variety: typeof variant.variety === 'string' ? variant.variety : null, price: typeof variant.price === 'number' ? variant.price : null }
}

/** The picked product's quantity and varieties, or null for the customer's own item. */
export function rowProduct(row: Row): PricedProduct | null {
  if (!row.productId || !row.variants) return null
  try {
    const variants: unknown = JSON.parse(row.variants)
    return Array.isArray(variants) ? { quantity: row.unit || null, variants: variants.map(toVariant) } : null
  } catch {
    return null
  }
}

/** The row's price (৳): its variety's price times its amount; null when that can't be known (staff price it). */
export function rowPrice(row: Row): number | null {
  const product = rowProduct(row)
  return product ? bazarLinePrice(product, { quantity: row.quantity, variety: row.variety }) : null
}
