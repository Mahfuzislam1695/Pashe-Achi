'use client'

import { type CustomerLocationDto, type CustomerLocationInput, type GeoPoint, joinAddress } from '@/shared'
import { MapPin, MapPinCheck } from 'lucide-react'
import { useId, useState } from 'react'

import { useLang } from '@/customer/lib/i18n'
import { LocationSheet } from './location-sheet'

/**
 * An address box's value: the address text (the map's for the pin, or what the customer typed),
 * the house, flat or road added in the map sheet, and the map pin once picked. Null is empty.
 */
export type AddressValue = {
  address: string
  details?: string
  pin: GeoPoint | null
  /** The customer typed the text (in the box or the sheet), so the map sheet opens in typing mode and keeps it. */
  typed?: boolean
} | null

/** The customer's own location as an address value. */
export const fromMyLocation = (location: CustomerLocationDto | null): AddressValue =>
  location ? { address: location.address, details: location.details || undefined, pin: { lat: location.lat, lng: location.lng } } : null

/** An order's address text and pin for a box. No text or no pin fails the form's schema. */
export const addressText = (value: AddressValue) => (value ? joinAddress(value) : '')
export const addressPin = (value: AddressValue) => value?.pin ?? undefined

/** A box's value as a location (signup), or undefined until it has both text and a pin. */
export const toLocation = (value: AddressValue): CustomerLocationInput | undefined =>
  value?.pin && value.address.trim() ? { address: value.address, details: value.details, ...value.pin } : undefined

/**
 * An address box: the customer types the address, and the map button inside it opens the map
 * sheet to put the pin on the place (orders and signup need the pin). Typed text opens the sheet
 * in typing mode, so moving the pin keeps it; otherwise the sheet's address comes from the map.
 * `inline` lays it out like the parcel screen's label-left rows.
 */
export function AddressField({
  label,
  value,
  onChange,
  inline = false,
}: {
  label: string
  value: AddressValue
  onChange: (value: AddressValue) => void
  inline?: boolean
}) {
  const { t } = useLang()
  const id = useId()
  const [open, setOpen] = useState(false)
  const pin = value?.pin ?? null
  const text = value ? joinAddress(value) : ''
  // The sheet's own house/flat box gets `details`, so its typing box gets the address alone.
  const typedText = value?.typed && value.address.trim() ? value.address : undefined

  return (
    <div className={inline ? 'field-row address-field' : 'field address-field'}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="input-wrap address-input">
        <input
          id={id}
          value={text}
          // The whole text becomes the address (details included); the pin stays where it was. An empty box with no pin is empty.
          onChange={event => onChange((event.target.value || pin) ? { address: event.target.value, pin, typed: true } : null)}
          placeholder={t('ঠিকানা লিখুন বা ম্যাপে বাছুন', 'Type the address or pick it on the map')}
          maxLength={300}
          autoComplete="street-address"
        />
        <button
          type="button"
          className={`address-map ${pin ? 'is-set' : ''}`}
          onClick={() => setOpen(true)}
          aria-label={pin ? t('ম্যাপে পিন দেওয়া আছে, বদলাতে চাপুন', 'Pin set on the map; tap to change it') : t('ম্যাপে লোকেশন বাছুন', 'Pick the location on the map')}
        >
          {pin ? <MapPinCheck size={16} aria-hidden="true" /> : <MapPin size={16} aria-hidden="true" />}
          <span className="address-map-label">{pin ? t('ম্যাপ', 'Map') : t('ম্যাপে বাছুন', 'Pick on map')}</span>
        </button>
      </div>
      {open && (
        <LocationSheet
          title={label}
          initial={pin && value ? { address: value.address, details: value.details, ...pin } : null}
          typedText={typedText}
          onSubmit={(location, { typed }) => onChange({ address: location.address, details: location.details, pin: { lat: location.lat, lng: location.lng }, typed })}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
