import { z } from 'zod'

import { LIST_SERVICES } from '../enums'
import { amount, optionalText, pageQuery, requiredText } from './common'

// Products: what the bazar and medicine lists suggest as the customer types, and (bazar) what a Home
// category's page lists. Staff set them up on /admin/products. A bazar product may carry a price for
// its usual quantity: the দর box shows it when the product is picked, and the order line starts from
// it. Staff still confirm every line in the quote. Medicine products carry no price.

// No defaults here: a partial update must leave out what it doesn't send (Zod 4's partial() keeps defaults).
const productFields = {
  nameBn: requiredText('product.name', 120),
  /** English falls back to the Bangla name. */
  nameEn: optionalText(120),
  /** The usual quantity, filled into an empty quantity box: "1 কেজি", "1 পাতা". */
  quantity: optionalText(40),
  /** Bazar: the variety box (দেশি). */
  variety: optionalText(80),
  /** Medicine: the company and category boxes. */
  company: optionalText(80),
  category: optionalText(80),
  /** Other names and spellings the search also matches, e.g. "alu, aloo". Never shown to customers. */
  keywords: optionalText(300),
  /** Bazar: the price (৳) for `quantity`; null clears it. A medicine product with one is `field.invalid`. */
  price: amount().nullable().optional(),
  /** Bazar: the Home category tile it is listed under; null takes it out of every category. */
  homeCategoryId: z.string({ error: 'field.invalid' }).min(1, { error: 'field.invalid' }).max(64, { error: 'field.invalid' }).nullable().optional(),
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

/** GET /products: what the customer has typed in an item box. */
export const productSearchQuerySchema = z.object({
  service: z.enum(LIST_SERVICES),
  q: z.string().trim().min(1).max(80),
})
export type ProductSearchQuery = z.infer<typeof productSearchQuerySchema>

const productFilters = {
  /** Either name or the other spellings. */
  q: z.string().trim().max(80).optional(),
  active: z.enum(['true', 'false']).optional(),
}

/** GET /admin/products. `category`: a Home category's id, or `none` for the bazar products in none. */
export const listProductsQuerySchema = z.object({ ...pageQuery, ...productFilters, service: z.enum(LIST_SERVICES).optional(), category: z.string().min(1).max(64).optional() })
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>

/** GET /admin/products/stats (the service aside, so both tabs get their count). */
export const productStatsQuerySchema = z.object(productFilters)
export type ProductStatsQuery = z.infer<typeof productStatsQuerySchema>
