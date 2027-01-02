import { z } from 'zod'

import { listKg, MIN_WHOLESALE_KG } from '../bazar-price'
import { ORDER_SORTS, ORDER_STATUSES, SERVICE_IDS } from '../enums'
import type { MessageCode } from '../messages'
import { amount, count, cursorQuery, isoDay, mobile, optionalText, orderedRange, pageQuery, rangeError, requiredText, scheduleSchema } from './common'
import { optionalPin } from './locations'

// The customer sends what they typed; the API computes every fee and total itself. Customers never
// send a price: staff price bazar and medicine lines and shifting's vehicle rent in a quote, LPG's
// prices are its products', and the rest comes from the Catalog. A bazar line picked from the products
// names it (`productId`), and the API copies that product's price onto the line for staff to confirm.

/** কাঁচা বাজার: item and quantity are required, variety is optional. */
export const bazarItemSchema = z.object({
  name: requiredText('bazar.rows', 120),
  quantity: requiredText('bazar.rows', 40),
  variety: optionalText(80),
  /** The suggested product the customer picked; the API copies its price onto the line while the name is still that product's. */
  productId: z.string().min(1).max(64).optional(),
})

/** The delivery type the customer chose (Catalog's list for the service); left out, the default type. */
const deliveryOptionId = z.string().min(1).max(64).optional()

/**
 * Bazar, medicine and LPG: the schedule is required unless the delivery type is এখনই (the API then sets
 * today and the current time). The forms send it for every other type, so its checks still apply.
 */
const listSchedule = scheduleSchema.optional()

/**
 * The customer's bill showed the delivery free. The API uses up a free delivery by itself (apps that send
 * nothing get it too); this only makes it refuse the order (free_delivery.unavailable) when none is left,
 * instead of charging for a delivery the customer saw as free.
 */
const freeDelivery = z.boolean({ error: 'field.invalid' }).optional()

export const createBazarOrderSchema = z
  .object({
    /** পাইকারি; false or left out (app 1.0.2 and older) is খুচরা. */
    wholesale: z.boolean().optional(),
    /**
     * পাইকারি: the shop, organisation or house the goods go to. The forms always send what is in the box,
     * so a blank one is refused; an app without the box (1.0.5 and older) sends none and still orders.
     * The API ignores it on a খুচরা order.
     */
    placeName: requiredText('bazar.place_name', 120).optional(),
    address: requiredText('bazar.details', 300),
    addressPin: optionalPin,
    contactMobile: mobile('bazar.details'),
    deliveryOptionId,
    schedule: listSchedule,
    items: z.array(bazarItemSchema).min(1, { error: 'bazar.details' }).max(60, { error: 'field.invalid' }),
    freeDelivery,
    note: optionalText(500),
  })
  // A পাইকারি list weighs at least 10 kg in all. `when` makes this run even if other fields failed
  // (so the form can still report it in the right order), but only on lines that are themselves valid.
  .refine(value => value?.wholesale !== true || listKg(value.items) >= MIN_WHOLESALE_KG, {
    error: 'bazar.wholesale_min',
    path: ['items'],
    when: payload => !payload.issues.some(issue => issue.path?.[0] === 'items'),
  })
export type CreateBazarOrderInput = z.infer<typeof createBazarOrderSchema>

/** বাসা বদল: the vehicle is chosen here; staff send its rent by distance in a quote. */
export const createShiftingOrderSchema = z.object({
  loadingArea: requiredText('shifting.areas', 200),
  unloadingArea: requiredText('shifting.areas', 200),
  loadingPin: optionalPin,
  unloadingPin: optionalPin,
  schedule: scheduleSchema,
  vehicleId: z.string({ error: 'shifting.vehicle' }).min(1, { error: 'shifting.vehicle' }).max(64),
  labourers: count('shifting.numbers', 50),
  loadingFloor: count('shifting.numbers', 60),
  unloadingFloor: count('shifting.numbers', 60),
  note: optionalText(500),
})
export type CreateShiftingOrderInput = z.infer<typeof createShiftingOrderSchema>

/** জরুরী ঔষুধ: all four columns are required in every row (the price comes in the quote). */
export const medicineItemSchema = z.object({
  name: requiredText('medicine.rows', 120),
  quantity: requiredText('medicine.rows', 40),
  company: requiredText('medicine.rows', 80),
  category: requiredText('medicine.rows', 80),
})

export const createMedicineOrderSchema = z
  .object({
    address: requiredText('medicine.details', 300),
    addressPin: optionalPin,
    contactMobile: mobile('medicine.details'),
    deliveryOptionId,
    schedule: listSchedule,
    prescriptionUploadId: z.string().min(1).max(64).optional(),
    items: z.array(medicineItemSchema).max(60, { error: 'field.invalid' }),
    freeDelivery,
    note: optionalText(500),
  })
  // A prescription or at least one medicine row. `when` makes this run even if other fields
  // failed, so the form can still report it in the right order.
  .refine(value => !!value?.prescriptionUploadId || (Array.isArray(value?.items) && value.items.length > 0), {
    error: 'medicine.details',
    path: ['items'],
    when: () => true,
  })
export type CreateMedicineOrderInput = z.infer<typeof createMedicineOrderSchema>

/** পণ্য আদান প্রদান */
export const createParcelOrderSchema = z.object({
  product: requiredText('parcel.details', 160),
  weight: optionalText(40),
  pickupAddress: requiredText('parcel.details', 300),
  dropoffAddress: requiredText('parcel.details', 300),
  pickupPin: optionalPin,
  dropoffPin: optionalPin,
  receiverMobile: mobile('parcel.details'),
  schedule: scheduleSchema,
  freeDelivery,
  note: optionalText(500),
})
export type CreateParcelOrderInput = z.infer<typeof createParcelOrderSchema>

/** At most this many of one LPG item in a line. */
export const MAX_LPG_COUNT = 20

/**
 * LPG: a product, its size when it has several (a ProductVariant's variety), and how many. A gas is a
 * refill, or with `newCylinder` a new cylinder full of it (app 1.0.3 sends none).
 */
export const lpgItemSchema = z.object({
  productId: z.string({ error: 'lpg.items' }).min(1, { error: 'lpg.items' }).max(64, { error: 'lpg.items' }),
  variety: optionalText(80),
  newCylinder: z.boolean({ error: 'lpg.items' }).optional(),
  count: z.number({ error: 'lpg.items' }).int({ error: 'lpg.items' }).min(1, { error: 'lpg.items' }).max(MAX_LPG_COUNT, { error: 'lpg.items' }),
})

/**
 * LPG prices are exact, so there is no quote to confirm later: `total` is the bill the customer saw,
 * and the API refuses the order (lpg.price_changed) when its own bill differs. It is only compared,
 * never stored. With a free delivery it is the bill after the waiver; app versions before 1.0.9 send
 * the one before it, which is taken too.
 */
export const createLpgOrderSchema = z.object({
  address: requiredText('lpg.details', 300),
  addressPin: optionalPin,
  contactMobile: mobile('lpg.details'),
  deliveryOptionId,
  schedule: listSchedule,
  items: z.array(lpgItemSchema).min(1, { error: 'lpg.details' }).max(30, { error: 'field.invalid' }),
  total: amount(),
  freeDelivery,
  note: optionalText(500),
})
export type CreateLpgOrderInput = z.infer<typeof createLpgOrderSchema>

/** The order each form reports its problems in (matches the original screens). */
export const FORM_ERROR_PRIORITY = {
  bazar: ['bazar.rows', 'bazar.details', 'bazar.place_name', 'bazar.wholesale_min', 'mobile.invalid', 'schedule.required', 'schedule.past'],
  shifting: ['shifting.areas', 'schedule.required', 'schedule.past', 'shifting.vehicle', 'shifting.numbers'],
  medicine: ['medicine.rows', 'medicine.details', 'mobile.invalid', 'schedule.required', 'schedule.past'],
  parcel: ['parcel.details', 'mobile.invalid', 'schedule.required', 'schedule.past'],
  lpg: ['lpg.items', 'lpg.details', 'mobile.invalid', 'schedule.required', 'schedule.past'],
  signup: ['auth.signup', 'mobile.invalid', 'location.address', 'password.required', 'password.short', 'referral.invalid'],
  login: ['auth.login', 'mobile.invalid', 'password.required', 'auth.no_account'],
  profile: ['profile.name', 'profile.mobile', 'mobile.invalid'],
  location: ['location.address'],
  quote: ['quote.items', 'quote.fees'],
  shiftingQuote: ['quote.vehicle'],
  offer: ['offer.title', 'offer.dates'],
} as const satisfies Record<string, readonly MessageCode[]>

export const listMyOrdersQuerySchema = z.object({
  ...cursorQuery,
  service: z.enum(SERVICE_IDS).optional(),
})
export type ListMyOrdersQuery = z.infer<typeof listMyOrdersQuerySchema>

// Admin

/** The filters the order list and its stats share (the stats leave out the status, so every status tab gets its count). */
const orderFilters = {
  service: z.enum(SERVICE_IDS).optional(),
  /** Which date from/to filter on: when the order was placed (default) or its delivery day. */
  dateBy: z.enum(['created', 'scheduled']).optional(),
  /** YYYY-MM-DD, inclusive, in Bangladesh time. */
  from: isoDay.optional(),
  to: isoDay.optional(),
  /** Order code (PA-1042 or 1042), customer name or mobile. */
  q: z.string().trim().max(80).optional(),
  customerId: z.string().max(64).optional(),
}

export const listOrdersQuerySchema = z
  .object({
    ...pageQuery,
    ...orderFilters,
    status: z.enum(ORDER_STATUSES).optional(),
    sort: z.enum(ORDER_SORTS).optional(),
  })
  .refine(orderedRange, rangeError)
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>

/** GET /admin/orders/stats. */
export const orderStatsQuerySchema = z.object(orderFilters).refine(orderedRange, rangeError)
export type OrderStatsQuery = z.infer<typeof orderStatsQuerySchema>

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: optionalText(500),
})
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>

/** One priced line of a quote: an existing line (`id`) or a new one staff added (no `id`). */
export const quoteItemSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: requiredText('quote.items', 120),
  quantity: requiredText('quote.items', 40),
  variety: optionalText(80),
  company: optionalText(80),
  category: optionalText(80),
  price: amount('quote.items'),
})

/**
 * Staff price a bazar or medicine order (PUT /admin/orders/:id/quote). `items` is the whole list:
 * lines left out are removed (e.g. not available), lines without an id are added (e.g. from a
 * prescription). The fees start as the Catalog's and staff may change them (a long way, a big
 * bazar); a fee left out keeps its current value. Medicine has no shopping fee. The note is shown
 * to the customer.
 */
export const quoteOrderSchema = z.object({
  items: z.array(quoteItemSchema).min(1, { error: 'quote.items' }).max(60, { error: 'field.invalid' }),
  serviceFee: amount('quote.fees').optional(),
  deliveryFee: amount('quote.fees').optional(),
  note: optionalText(500),
})
export type QuoteOrderInput = z.infer<typeof quoteOrderSchema>
export type QuoteItemInput = z.infer<typeof quoteItemSchema>

/**
 * Staff price a shifting order (PUT /admin/orders/:id/shifting-quote): the vehicle rent, set by the
 * distance between the loading and unloading areas. Labour and floors keep the Catalog rates the
 * order was placed with. The note is shown to the customer.
 */
export const shiftingQuoteSchema = z.object({
  vehicleRate: amount('quote.vehicle'),
  note: optionalText(500),
})
export type ShiftingQuoteInput = z.infer<typeof shiftingQuoteSchema>

/**
 * The customer confirms a quote (POST /orders/:id/confirm) with the quote they saw: its version
 * (every quote adds one) and total. A newer quote, even with the same total, can't be confirmed unseen.
 */
export const confirmOrderSchema = z.object({ total: amount(), quoteVersion: z.number().int().min(0).max(1_000_000) })
export type ConfirmOrderInput = z.infer<typeof confirmOrderSchema>
