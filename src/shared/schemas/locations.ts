import { z } from 'zod'

import { LANGS } from '../enums'
import { optionalText, requiredText } from './common'

/** A map pin. */
export const geoPointSchema = z.object({
  lat: z.number({ error: 'field.invalid' }).min(-90, { error: 'field.invalid' }).max(90, { error: 'field.invalid' }),
  lng: z.number({ error: 'field.invalid' }).min(-180, { error: 'field.invalid' }).max(180, { error: 'field.invalid' }),
})

/**
 * An order address's map pin, optional: only app versions before 1.0.8 send one. Addresses are typed
 * everywhere else (owner's choice: no map).
 */
export const optionalPin = geoPointSchema.optional()

/**
 * The customer's own location (signup, PUT /me/location), as they typed it: the address, and the
 * house, flat or road. Only app versions before 1.0.8 send a pin: both coordinates or neither.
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

/** GET /geo/reverse (app versions before 1.0.8): the address text for a pin. */
export const reverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  lang: z.enum(LANGS).default('bn'),
})
export type ReverseGeocodeQuery = z.infer<typeof reverseGeocodeQuerySchema>
