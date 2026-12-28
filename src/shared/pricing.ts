import { toAmount } from './format'

/**
 * Fees and rates in taka. The API stores one row of these; admins edit it in Catalog (ফি ও রেট).
 * `bazarDeliveryFee`, `medicineDeliveryFee` and `lpgDeliveryFee` are not stored: the API fills them with the
 * charge of each service's default delivery type (`defaultDeliveryOption`), what the landing page, the banners
 * and app 1.0.0 show; an order's charge is its chosen type's.
 */
export interface Pricing {
  bazarShoppingFee: number
  bazarDeliveryFee: number
  medicineDeliveryFee: number
  lpgDeliveryFee: number
  parcelDeliveryFee: number
  wagePerLabourer: number
  loadingRatePerFloor: number
  unloadingRatePerFloor: number
}

/** What the Pricing row stores, and PUT /admin/catalog/pricing takes: everything but the delivery types' charges. */
export type StoredPricing = Omit<Pricing, 'bazarDeliveryFee' | 'medicineDeliveryFee' | 'lpgDeliveryFee'>

export const storedPricing = ({ bazarDeliveryFee: _bazar, medicineDeliveryFee: _medicine, lpgDeliveryFee: _lpg, ...stored }: Pricing): StoredPricing => stored

/** The defaults from the paper sketches. Used to seed the database (the delivery charges seed the নরমাল delivery types). */
export const DEFAULT_PRICING: Pricing = {
  bazarShoppingFee: 150,
  bazarDeliveryFee: 80,
  medicineDeliveryFee: 60,
  lpgDeliveryFee: 80,
  parcelDeliveryFee: 60,
  wagePerLabourer: 150,
  loadingRatePerFloor: 50,
  unloadingRatePerFloor: 20,
}

/**
 * The sketch gives one vehicle rate (1200), so every seeded vehicle starts with it. A vehicle's rate
 * is its starting rate: staff set each order's vehicle rent by distance in a quote.
 */
export const DEFAULT_VEHICLES = [
  { slug: 'covered-van', nameBn: 'কাভার্ড ভ্যান', nameEn: 'Covered van', rate: 1200 },
  { slug: 'pickup', nameBn: 'পিকআপ ভ্যান', nameEn: 'Pickup van', rate: 1200 },
  { slug: 'truck', nameBn: 'ট্রাক', nameEn: 'Truck', rate: 1200 },
] as const

/**
 * How an order's total is split. Stored on every order as a snapshot, so later price changes
 * never alter an existing bill.
 * - bazar: items + shopping fee + delivery
 * - medicine: items + delivery
 * - shifting: vehicle (items) + labour and floors (service fee)
 * - parcel: delivery only
 * - lpg: items (each unit price × its count) + delivery
 */
export interface Bill {
  itemsTotal: number
  serviceFee: number
  deliveryFee: number
  total: number
}

const bill = (itemsTotal: number, serviceFee: number, deliveryFee: number): Bill => ({
  itemsTotal,
  serviceFee,
  deliveryFee,
  total: itemsTotal + serviceFee + deliveryFee,
})

const sum = (prices: readonly (number | string | null | undefined)[]) => prices.reduce<number>((total, price) => total + toAmount(price), 0)

/** The delivery charge is the chosen delivery type's (left out: the default type's). */
export const calcBazar = (pricing: Pricing, prices: readonly (number | string | null | undefined)[], deliveryFee = pricing.bazarDeliveryFee) =>
  bill(sum(prices), pricing.bazarShoppingFee, deliveryFee)

export const calcMedicine = (pricing: Pricing, prices: readonly (number | string | null | undefined)[], deliveryFee = pricing.medicineDeliveryFee) =>
  bill(sum(prices), 0, deliveryFee)

export interface ShiftingInput {
  /** Null until staff price the vehicle by distance: the bill is then labour and floors only. */
  vehicleRate: number | null
  labourers: number | string
  loadingFloor: number | string
  unloadingFloor: number | string
}

export const shiftingCharges = (pricing: Pricing, input: ShiftingInput) => ({
  vehicle: toAmount(input.vehicleRate),
  labour: toAmount(input.labourers) * pricing.wagePerLabourer,
  loading: toAmount(input.loadingFloor) * pricing.loadingRatePerFloor,
  unloading: toAmount(input.unloadingFloor) * pricing.unloadingRatePerFloor,
})

export const calcShifting = (pricing: Pricing, input: ShiftingInput) => {
  const charges = shiftingCharges(pricing, input)
  return bill(charges.vehicle, charges.labour + charges.loading + charges.unloading, 0)
}

export const calcParcel = (pricing: Pricing) => bill(0, 0, pricing.parcelDeliveryFee)

/** An LPG line: the price of one (a refill, a regulator …) and how many. */
export interface LpgLine {
  unitPrice: number
  count: number
}

export const lpgLinePrice = (line: LpgLine) => toAmount(line.unitPrice) * toAmount(line.count)

/** LPG's exact bill: the form shows it, and the API works it out again from the same prices. */
export const calcLpg = (pricing: Pricing, lines: readonly LpgLine[], deliveryFee = pricing.lpgDeliveryFee) => bill(sum(lines.map(lpgLinePrice)), 0, deliveryFee)
