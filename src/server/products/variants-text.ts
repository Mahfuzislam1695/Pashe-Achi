import type { ProductVariant } from '../generated/prisma/client'

/** "পুকুরের ৳345, নদীর ৳480", or "12 kg ৳2250 (new cylinder ৳3650)": a product's varieties as the history log shows them; null for none. */
export const variantsText = (variants: readonly Pick<ProductVariant, 'variety' | 'price' | 'cylinderPrice'>[]) =>
  variants
    .map(({ variety, price, cylinderPrice }) => [variety, price === null ? null : `৳${price}`, cylinderPrice === null ? null : `(new cylinder ৳${cylinderPrice})`].filter(Boolean).join(' '))
    .join(', ') || null
