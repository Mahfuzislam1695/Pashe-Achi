import { varietyKey } from './bazar-price'

/**
 * The size an LPG line names, among its product's: matched exactly (ignoring case and spacing), and
 * only one with a price. Null when the product no longer sells it. A product without sizes has one
 * unnamed row, which a line without a size matches. The form and the API both use this.
 */
export const lpgSize = <V extends { variety: string | null; price: number | null }>(sizes: readonly V[], variety: string | null | undefined): (V & { price: number }) | null =>
  sizes.find((size): size is V & { price: number } => !!size.price && varietyKey(size.variety) === varietyKey(variety)) ?? null
