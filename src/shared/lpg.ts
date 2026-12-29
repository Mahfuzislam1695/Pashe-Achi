import { varietyKey } from './bazar-price'

// What an LPG line costs and how the form finds it. The website, the API (orders.service.ts lpgLines)
// and the app (mobile/lib/core/lpg.dart, a port with the same names) all use this; lpg.cases.json holds
// the search cases both test suites run.

/**
 * The size an LPG line names, among its product's: matched exactly (ignoring case and spacing), and
 * only one with a price. Null when the product no longer sells it. A product without sizes has one
 * unnamed row, which a line without a size matches.
 */
export const lpgSize = <V extends { variety: string | null; price: number | null }>(sizes: readonly V[], variety: string | null | undefined): (V & { price: number }) | null =>
  sizes.find((size): size is V & { price: number } => !!size.price && varietyKey(size.variety) === varietyKey(variety)) ?? null

/** The same for a new cylinder of a gas company's size, full of gas: only one with its own price. */
export const lpgCylinder = <V extends { variety: string | null; cylinderPrice?: number | null }>(sizes: readonly V[], variety: string | null | undefined): (V & { cylinderPrice: number }) | null =>
  sizes.find((size): size is V & { cylinderPrice: number } => !!size.cylinderPrice && varietyKey(size.variety) === varietyKey(variety)) ?? null

/** What the search reads of a choice: its names, staff's other spellings (comma-separated) and its size. */
export type LpgSearchable = { names: readonly string[]; keywords: string | null; size: string | null }

/** Words that say nothing about which gas: "যমুনা গ্যাস ১২ কেজি" looks for যমুনা and 12. */
const COMMON_WORDS = ['গ্যাস', 'gas', 'এলপিজি', 'lpg', 'এলপি', 'lp', 'সিলিন্ডার', 'cylinder', 'রিফিল', 'refill', 'কেজি', 'কেজী', 'kg', 'kgs', 'কিলো', 'kilo']

/** "আই গ্যাস-১২কেজি" as আই, গ্যাস, 12 and কেজি: Latin digits, one spelling, lower case, numbers apart. */
const wordsOf = (text: string) =>
  varietyKey(text)
    .replace(/(\d)([^\d.\s])/g, '$1 $2')
    .replace(/([^\d.\s])(\d)/g, '$1 $2')
    .split(/[^\p{L}\p{M}\p{N}.]+/u)
    .map(word => (/^\d/.test(word) ? word.replace(/\.+$/, '') : word.replaceAll('.', '')))
    .filter(Boolean)

const isNumber = (word: string) => /^\d/.test(word)
const telling = (words: string[]) => {
  const rest = words.filter(word => !COMMON_WORDS.includes(word))
  return rest.length ? rest : words
}

/** How well a choice matches: 0 by name, 1 by another spelling, 2 by its size or a common word; null when a word matches nothing. */
function rankOf(option: LpgSearchable, words: string[]): number | null {
  const size = wordsOf(option.size ?? '')
  // Each telling word, and the whole run together ("আইগ্যাস").
  const sayings = (texts: readonly string[]) => texts.map(wordsOf).flatMap(saying => [...telling(saying), saying.join('')])
  const names = sayings(option.names)
  const spellings = sayings((option.keywords ?? '').split(','))
  const starts = (texts: string[], word: string) => texts.some(text => text.startsWith(word))
  // A name written apart: "জে এম আই" is জেএমআই.
  const run = words.filter(word => !isNumber(word)).join('')
  const apart = !!run && starts([...names, ...spellings], run)
  let rank = apart ? 0 : 2
  for (const word of words) {
    if (isNumber(word)) {
      if (!starts(size, word) && !starts(names, word)) return null
    } else if (apart) continue
    else if (starts(names, word)) rank = 0
    else if (starts(spellings, word)) rank = Math.min(rank, 1)
    else if (!starts(size, word) && !starts(COMMON_WORDS, word)) return null
  }
  return rank
}

/**
 * The choices that fit what the customer typed, best first, else in staff's order: every word starts a
 * word of a name, another spelling or the size, in either language and either digits ("যমুনা", "jam",
 * "১২ কেজি", "12"). Nothing typed fits all of them.
 */
export function searchLpg<O extends LpgSearchable>(options: readonly O[], query: string): O[] {
  const words = wordsOf(query)
  // A word like গ্যাস must not put "গ্যাস" companies first when another word names one.
  const ranked = options.flatMap((option, index) => {
    const rank = rankOf(option, telling(words))
    return rank === null || rankOf(option, words) === null ? [] : [{ option, index, rank }]
  })
  return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map(({ option }) => option)
}

/** A company's name as compared: "ওমেরা গ্যাস" is ওমেরা, "I Gas" is igas. */
export const lpgNameKey = (name: string) => telling(wordsOf(name)).join('')

/** The one choice the text names in full, company and size ("আই গ্যাস ১২ কেজি", "jamuna 12"); null for less, or for two. */
export function exactLpg<O extends LpgSearchable>(options: readonly O[], query: string): O | null {
  const typed = lpgNameKey(query)
  if (!typed) return null
  const found = options.filter(option => [...option.names, ...(option.keywords ?? '').split(',')].some(name => name.trim() && lpgNameKey(name) + lpgNameKey(option.size ?? '') === typed))
  return found.length === 1 ? found[0]! : null
}
