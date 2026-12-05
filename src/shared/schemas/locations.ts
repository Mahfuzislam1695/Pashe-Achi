import { z } from 'zod'

import { LANGS } from '../enums'
import { optionalText, requiredText } from './common'

/** A map pin. */
export const geoPointSchema = z.object({
  lat: z.number({ error: 'field.invalid' }).min(-90, { error: 'field.invalid' }).max(90, { error: 'field.invalid' }),
  lng: z.number({ error: 'field.invalid' }).min(-180, { error: 'field.invalid' }).max(180, { error: 'field.invalid' }),
})

/**
 * An order address's map pin, optional: the website's address boxes take typed text alone (owner's
 * choice) and send the pin of the customer's saved location only while its text is unchanged; the
 * app sends one for every address.
 */
export const optionalPin = geoPointSchema.optional()

/**
 * The customer's own location (signup, PUT /me/location). `address` is what the customer typed
 * (signup's box, or ঠিকানা নিজে লিখুন in the map sheet) or what the map gave for the pin; `details`
 * is the house, flat or road added in the map sheet. The pin is optional (signup on the website has
 * no map; the map sheet and the app always send one), but it is both coordinates or neither.
 */
export const customerLocationSchema = z
  .object(
    {
      address: requiredText('location.address', 300),
      details: optionalText(120),
      lat: geoPointSchema.shape.lat.optional(),
      lng: geoPointSchema.shape.lng.optional(),
    },
    { error: 'location.address' },
  )
  .refine(value => (value.lat === undefined) === (value.lng === undefined), { error: 'field.invalid', path: ['lng'] })
export type CustomerLocationInput = z.infer<typeof customerLocationSchema>

/** GET /geo/reverse: the address text for a pin. */
export const reverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  lang: z.enum(LANGS).default('bn'),
})
export type ReverseGeocodeQuery = z.infer<typeof reverseGeocodeQuerySchema>
