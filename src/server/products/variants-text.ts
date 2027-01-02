import type { ProductVariant } from '../generated/prisma/client'

type PricedVariant = Pick<ProductVariant, 'variety' | 'price' | 'cylinderPrice'> & Partial<Pick<ProductVariant, 'wholesalePrice'>>

/** "পুকুরের ৳345 (wholesale ৳300), নদীর ৳480", or "12 kg ৳2250 (new cylinder ৳3650)": a product's varieties as the history log shows them; null for none. */
export const variantsText = (variants: readonly PricedVariant[]) =>
  variants
    .map(({ variety, price, wholesalePrice, cylinderPrice }) =>
      [variety, price === null ? null : `৳${price}`, wholesalePrice ? `(wholesale ৳${wholesalePrice})` : null, cylinderPrice === null ? null : `(new cylinder ৳${cylinderPrice})`].filter(Boolean).join(' '),
    )
    .join(', ') || null
