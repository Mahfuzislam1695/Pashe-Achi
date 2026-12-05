'use client'

import { type CustomerLocationDto, type GeoPoint, joinAddress, toGeoPoint } from '@/shared'

import { useLang } from '@/customer/lib/i18n'
import { Field, InlineField } from './ui'

/**
 * An address box's value: the text, and the pin of the customer's saved location while the text is
 * still that location's (staff then get a map link). Null is empty.
 */
export type AddressValue = { text: string; pin: GeoPoint | null } | null

/** The customer's own location as a box's starting value. */
export const fromMyLocation = (location: CustomerLocationDto | null): AddressValue =>
  location ? { text: joinAddress(location), pin: toGeoPoint(location.lat, location.lng) } : null

/** An order's address text and its optional pin. No text fails the form's schema. */
export const addressText = (value: AddressValue) => value?.text ?? ''
export const addressPin = (value: AddressValue) => value?.pin ?? undefined

/**
 * An address box on an order form (owner's choice): the customer types the address; there is no map
 * here. `inline` lays it out like the parcel screen's label-left rows.
 */
export function AddressField({ label, value, onChange, inline = false }: { label: string; value: AddressValue; onChange: (value: AddressValue) => void; inline?: boolean }) {
  const { t } = useLang()
  const Wrap = inline ? InlineField : Field
  return (
    <Wrap label={label}>
      <input
        value={value?.text ?? ''}
        // Typing drops the saved location's pin: it can't be seen or moved here, so it may no longer match the text.
        onChange={event => onChange(event.target.value ? { text: event.target.value, pin: null } : null)}
        placeholder={t('ঠিকানা লিখুন', 'Type the address')}
        maxLength={300}
        autoComplete="street-address"
      />
    </Wrap>
  )
}
