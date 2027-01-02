import type { ProductVariantDto } from './types'

// A bazar line's price from the product picked (owner's request: "2 কেজি" costs twice "1 কেজি").
// A product's varieties carry prices for its usual quantity ("1 কেজি"); the line's price is the
// picked variety's price times how many of that quantity the customer asked for. The website, the
// API (orders.service.ts productRates) and the app (mobile/lib/core/bazar_price.dart, a port with the
// same names) all use this, so the দর box, the bill and the order line agree. bazar-price.cases.json
// holds the cases both test suites run.

type Kind = 'mass' | 'volume' | 'count' | 'other'
/** `base`: grams, millilitres or pieces in one of the unit; 1 for any other word. `text`: the word as shown. */
export type QuantityUnit = { kind: Kind; base: number; key: string; text: string }
/** "2 কেজি" is `{ amount: 2, unit: কেজি }`; a bare number has no unit. */
export type Quantity = { amount: number; unit: QuantityUnit | null }

/** A line can ask for at most this many of the product's quantity; more is a typo, priced by staff. */
const MAX_FACTOR = 1000
/** `amount()`'s maximum in schemas/common.ts. */
const MAX_PRICE = 10_000_000

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯'
/** ড়, ঢ়, য় have a one-letter and a letter + nukta spelling; folding to the second makes both match. */
const NUKTA_LETTERS: Record<string, string> = { 'ড়': 'ড়', 'ঢ়': 'ঢ়', 'য়': 'য়' }

/** Latin digits, single spaces, trimmed. */
const clean = (text: string) =>
  text
    .replace(/[০-৯]/g, digit => String(BANGLA_DIGITS.indexOf(digit)))
    .replace(/\s+/g, ' ')
    .trim()

/** `clean`, then one spelling of ড়/ঢ়/য় and lower case: the form words are compared in. */
const fold = (text: string) => clean(text).replace(/[ড়ঢ়য়]/g, letter => NUKTA_LETTERS[letter] ?? letter).toLowerCase()

/** A unit's lookup key: folded, without spaces and dots ("কে.জি" is কেজি). */
const unitKey = (text: string) => fold(text).replace(/[\s.]/g, '')

const UNITS: [Kind, number, string[]][] = [
  ['mass', 1000, ['কেজি', 'কেজী', 'কিলো', 'কিলোগ্রাম', 'kg', 'kgs', 'kilo', 'kilogram', 'kilograms']],
  ['mass', 1, ['গ্রাম', 'গ্রা', 'g', 'gm', 'gms', 'gr', 'gram', 'grams']],
  ['mass', 250, ['পোয়া']],
  // The market's maund is 40 kg; wholesale lists are often written in it.
  ['mass', 40_000, ['মণ', 'মন', 'maund', 'mon']],
  ['mass', 1_000_000, ['টন', 'ton', 'tons', 'tonne']],
  ['volume', 1000, ['লিটার', 'লি', 'l', 'lt', 'ltr', 'litre', 'liter', 'litres', 'liters']],
  ['volume', 1, ['মিলি', 'মিলিলিটার', 'ml']],
  ['count', 1, ['পিস', 'পিছ', 'পিচ', 'টি', 'টা', 'খানা', 'pc', 'pcs', 'piece', 'pieces']],
  ['count', 4, ['হালি', 'hali']],
  ['count', 12, ['ডজন', 'dozen', 'dz']],
  ['count', 2, ['জোড়া', 'pair', 'pairs']],
]
const UNIT_BY_KEY = new Map(UNITS.flatMap(([kind, base, words]) => words.map(word => [unitKey(word), { kind, base }] as const)))

/** Amounts written as words; longer words first, so আধা wins over আধ. */
const AMOUNT_WORDS: [string, number][] = (
  [
    ['আধা', 0.5],
    ['আধ', 0.5],
    ['হাফ', 0.5],
    ['half', 0.5],
    ['দেড়', 1.5],
    ['আড়াই', 2.5],
    ['এক', 1],
    ['দুই', 2],
    ['দু', 2],
    ['তিন', 3],
    ['চার', 4],
    ['পাঁচ', 5],
    ['ছয়', 6],
    ['সাত', 7],
    ['আট', 8],
    ['নয়', 9],
    ['দশ', 10],
  ] as [string, number][]
)
  .map(([word, amount]): [string, number] => [fold(word), amount])
  .sort((a, b) => b[0].length - a[0].length)

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 }

/** The unit a word names: a known one, or any other word, which matches only itself. */
function toUnit(rest: string): QuantityUnit | null {
  const key = unitKey(rest)
  if (!key) return null
  const known = UNIT_BY_KEY.get(key)
  return known ? { ...known, key, text: rest } : { kind: 'other', base: 1, key, text: rest }
}

/**
 * Reads a quantity: "2 কেজি", "২ কেজি", "1.5 kg", "1/2 কেজি", "½ kg", "৫০০ গ্রাম", "আধা কেজি",
 * "দেড় কেজি", "2 হালি", "দুইটা", "3" or "কেজি" (one). Null when there is no amount to read.
 */
export function parseQuantity(text: string | null | undefined): Quantity | null {
  const folded = fold(text ?? '')
  if (!folded) return null
  let amount: number | null = null
  let rest = folded
  const number = /^(\d+(?:\.\d+)?)?\s*([½¼¾])?(?:\s*\/\s*(\d+))?/.exec(folded)
  if (number?.[0].trim()) {
    const [, whole, fraction, divisor] = number
    if (divisor !== undefined && (whole === undefined || fraction !== undefined)) return null
    amount = (whole === undefined ? 0 : Number(whole)) + (fraction ? (FRACTIONS[fraction] ?? 0) : 0)
    if (divisor !== undefined) amount /= Number(divisor)
    rest = folded.slice(number[0].length).trim()
  } else {
    for (const [word, value] of AMOUNT_WORDS) {
      if (!folded.startsWith(word)) continue
      const after = folded.slice(word.length)
      // A word must end there ("আট", not "আটা"), unless a unit follows at once ("দুইটা").
      if (after && !after.startsWith(' ') && !UNIT_BY_KEY.has(unitKey(after))) continue
      amount = value
      rest = after.trim()
      break
    }
  }
  const unit = toUnit(rest)
  if (amount === null) {
    // A unit alone is one of it ("কেজি"); any other text has no amount.
    if (!unit || unit.kind === 'other') return null
    amount = 1
  }
  return Number.isFinite(amount) && amount > 0 ? { amount, unit } : null
}

/**
 * How many of the product's quantity the line asks for: "2 কেজি" of "1 কেজি" is 2, "500 গ্রাম" is
 * 0.5. A bare number counts the product's quantity ("2" is twice it). Null when the two can't be
 * compared (কেজি against পিস, an amount that can't be read) or the answer is out of range.
 */
export function quantityFactor(line: string | null | undefined, productQuantity: string | null | undefined): number | null {
  if (!clean(line ?? '')) return null
  // The very words the product has (an empty quantity box filled on pick) are one of it, readable or not.
  if (fold(line ?? '') === fold(productQuantity ?? '')) return 1
  const asked = parseQuantity(line)
  if (!asked) return null
  const usual: Quantity | null = clean(productQuantity ?? '') ? parseQuantity(productQuantity) : { amount: 1, unit: null }
  if (!usual) return null
  let factor: number | null
  if (!asked.unit) factor = asked.amount
  else if (!usual.unit || asked.unit.kind !== usual.unit.kind) factor = null
  else if (asked.unit.kind === 'other') factor = asked.unit.key === usual.unit.key ? asked.amount / usual.amount : null
  else factor = (asked.amount * asked.unit.base) / (usual.amount * usual.unit.base)
  return factor !== null && Number.isFinite(factor) && factor > 0 && factor <= MAX_FACTOR ? factor : null
}

/** How varieties are compared: trimmed, single-spaced, ignoring case and the spelling of ড়/ঢ়/য়. */
export const varietyKey = (variety: string | null | undefined) => fold(variety ?? '')

/**
 * The variety a line names. A blank variety is the product's plain row, else its first. A product with
 * one row and no variety on it ignores the line's variety (that box is the customer's own note).
 * Anything else is the customer's own variety: null, for staff to price.
 */
export function pickVariant<V extends ProductVariantDto>(variants: readonly V[], variety: string | null | undefined): V | null {
  const [first] = variants
  if (!first) return null
  if (variants.length === 1 && !varietyKey(first.variety)) return first
  const key = varietyKey(variety)
  if (!key) return variants.find(variant => !varietyKey(variant.variety)) ?? first
  return variants.find(variant => varietyKey(variant.variety) === key) ?? null
}

/** What a picked bazar product brings to its line: its usual quantity and its varieties. */
export type PricedProduct = { quantity: string | null; variants: readonly ProductVariantDto[] }

/** The line's price (৳): the variety's price times the amount, rounded to whole taka; null when any part is missing. */
export function bazarLinePrice(product: PricedProduct, line: { quantity: string | null | undefined; variety?: string | null | undefined }): number | null {
  const variant = pickVariant(product.variants, line.variety)
  if (variant?.price === null || variant?.price === undefined) return null
  const factor = quantityFactor(line.quantity, product.quantity)
  if (factor === null) return null
  const price = Math.round(variant.price * factor)
  return price <= MAX_PRICE ? price : null
}

/** 1.5, 2, 0.25: at most two decimals, no trailing zeros. */
const formatAmount = (value: number) => String(Math.round(value * 100) / 100)

/** The least a পাইকারি (wholesale) bazar list may weigh in all, in kg (owner's rule). */
export const MIN_WHOLESALE_KG = 10

/**
 * What a list weighs in kg, to the gram: the sum of the lines written in a weight (কেজি, গ্রাম,
 * পোয়া, মণ, টন). Lines in anything else (হালি, লিটার, আঁটি) and bare numbers don't count, since
 * nobody can tell their weight.
 */
export function listKg(lines: readonly { quantity?: string | null | undefined }[]): number {
  const grams = lines.reduce((sum, line) => {
    const asked = parseQuantity(line.quantity)
    return asked?.unit?.kind === 'mass' ? sum + asked.amount * asked.unit.base : sum
  }, 0)
  return Math.round(grams) / 1000
}

/**
 * A product as a পাইকারি list has it: each variety at its পাইকারি price, for the same quantity as the খুচরা
 * one (owner's rule). One without a পাইকারি price has none here, never the খুচরা one, and staff price it.
 */
export const wholesalePriced = <P extends { variants: readonly ProductVariantDto[] }>(product: P): P => ({ ...product, variants: product.variants.map(variant => ({ ...variant, price: variant.wholesalePrice ?? null })) })

const MEASURED_STEPS = [0.5, 1, 1.5, 2, 3, 5]
const COUNTED_STEPS = [1, 2, 3, 4, 5, 10]
/** A পাইকারি list's quick picks, in kg whatever the product's usual weight. */
const WHOLESALE_KG = [5, 10, 20, 30, 40, 50]

/**
 * The quick picks a picked product's quantity box offers: for "1 কেজি", 500 গ্রাম, 1 কেজি, 1.5 কেজি,
 * 2 কেজি, 3 কেজি and 5 কেজি (in kg once 1000 g or more, in the product's script); for "1 হালি", 1 to
 * 5 and 10 হালি. None when the product's quantity has no unit to step by. On a পাইকারি list a product
 * sold by weight offers 5 to 50 কেজি instead.
 */
export function quantityChoices(productQuantity: string | null | undefined, wholesale = false): string[] {
  const usual = parseQuantity(productQuantity)
  if (!usual?.unit) return []
  const { unit } = usual
  if (unit.kind === 'mass' || unit.kind === 'volume') {
    const bangla = /[ঀ-৿]/.test(productQuantity ?? '')
    const [large, small] = unit.kind === 'mass' ? (bangla ? ['কেজি', 'গ্রাম'] : ['kg', 'g']) : bangla ? ['লিটার', 'মিলি'] : ['L', 'ml']
    if (wholesale && unit.kind === 'mass') return WHOLESALE_KG.map(kg => `${kg} ${large}`)
    const base = usual.amount * unit.base
    return [...new Set(MEASURED_STEPS.map(step => base * step).map(value => (value >= 1000 ? `${formatAmount(value / 1000)} ${large}` : `${formatAmount(value)} ${small}`)))]
  }
  return [...new Set(COUNTED_STEPS.map(step => `${formatAmount(usual.amount * step)} ${unit.text}`))]
}

/** A price for the product's quantity, as the দর box shows it when the amount can't be read: "৳345/কেজি", "৳120/500 গ্রাম". */
export function rateLabel(price: number, productQuantity: string | null | undefined): string {
  const usual = clean(productQuantity ?? '')
  if (!usual) return `৳${price}`
  // "1 কেজি" reads as per কেজি.
  const per = /^1(?![\d./])\s*(.+)$/.exec(usual)?.[1] ?? usual
  return `৳${price}/${per}`
}
