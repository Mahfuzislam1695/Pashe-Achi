'use client'

import { type CustomerLocationDto, joinAddress } from '@/shared'

import { useLang } from '@/customer/lib/i18n'
import { Field, InlineField } from './ui'

/** The customer's own location as an address box's starting text. */
export const fromMyLocation = (location: CustomerLocationDto | null) => (location ? joinAddress(location) : '')

/**
 * An address box on an order form (owner's choice): the customer types the address; there is no map
 * anywhere. `inline` lays it out like the parcel screen's label-left rows.
 */
export function AddressField({ label, value, onChange, inline = false }: { label: string; value: string; onChange: (value: string) => void; inline?: boolean }) {
  const { t } = useLang()
  const Wrap = inline ? InlineField : Field
  return (
    <Wrap label={label}>
      <input value={value} onChange={event => onChange(event.target.value)} placeholder={t('ঠিকানা লিখুন', 'Type the address')} maxLength={300} autoComplete="street-address" />
    </Wrap>
  )
}
