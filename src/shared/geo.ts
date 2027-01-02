/**
 * A map pin, in WGS 84 degrees. Neither front end shows or sends one any more (owner's choice: typed
 * addresses only); app versions before 1.0.8 still do, so the API keeps taking and returning them.
 */
export interface GeoPoint {
  lat: number
  lng: number
}

/**
 * A location as one line: the house/flat/road, then the address. An order address box starts with
 * this text for the customer's own location.
 */
export const joinAddress = ({ address, details }: { address: string; details?: string | null }) =>
  details?.trim() ? `${details.trim()}, ${address}` : address

/** A pin from two nullable columns: null unless both are set. */
export const toGeoPoint = (lat: number | null | undefined, lng: number | null | undefined): GeoPoint | null =>
  lat == null || lng == null ? null : { lat, lng }

/**
 * The area of an address for a one-line label (Home's location row): its last two parts, since
 * addresses here go from finest to coarsest ("…, মিরপুর ১০, ঢাকা-১২১৬" → "মিরপুর ১০, ঢাকা-১২১৬").
 */
export const shortArea = (address: string) =>
  address
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .slice(-2)
    .join(', ')
