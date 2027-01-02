'use client'

import { type CustomerLocationDto, type CustomerLocationInput, customerLocationSchema, FORM_ERROR_PRIORITY, type MessageCode, validateForm } from '@/shared'
import { Check, X } from 'lucide-react'
import { type FormEvent, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useLang } from '@/customer/lib/i18n'
import { errorCode, useSaveMyLocation } from '@/customer/lib/queries'
import { useModal } from '@/customer/lib/use-modal'
import { Field, FormError } from './ui'

const PRIORITY = FORM_ERROR_PRIORITY.location

/**
 * আমার লোকেশন, for Home and Profile: the customer types the address and, if they like, the house,
 * flat or road (owner's choice: no map anywhere). Saving replaces the old location. Full screen on a
 * phone, a centred dialog on the web from 1024px. Render it only while open.
 */
export function LocationSheet({ location, onSaved, onClose }: { location: CustomerLocationDto | null; onSaved?: () => void; onClose: () => void }) {
  const { t } = useLang()
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const saveLocation = useSaveMyLocation()
  const [draft, setDraft] = useState<CustomerLocationInput>({ address: location?.address ?? '', details: location?.details ?? '' })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<MessageCode | null>(null)
  useModal(dialogRef, onClose)

  const edit = (key: 'address' | 'details') => (event: React.ChangeEvent<HTMLInputElement>) => {
    setDraft({ ...draft, [key]: event.target.value })
    setError(null)
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const check = validateForm(customerLocationSchema, draft, PRIORITY)
    if (!check.success) return setError(check.code)
    setPending(true)
    try {
      await saveLocation(check.data)
      onSaved?.()
      onClose()
    } catch (failure) {
      setError(errorCode(failure, PRIORITY))
    } finally {
      setPending(false)
    }
  }

  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      className="sheet-layer mode-web"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={dialogRef}>
        <header className="sheet-head">
          <h2 id={titleId}>{t('আমার লোকেশন', 'My location')}</h2>
          <button type="button" className="sheet-close" aria-label={t('বন্ধ করুন', 'Close')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        {/* The buttons follow the boxes, so a phone's keyboard doesn't cover them. */}
        <form className="sheet-body" onSubmit={submit} noValidate>
          <div className="sheet-fields">
            <Field label={t('ঠিকানা', 'Address')}>
              <input value={draft.address} onChange={edit('address')} placeholder={t('যেমন: মিরপুর ১০, সেকশন ২, ঢাকা', 'e.g. Mirpur 10, Section 2, Dhaka')} maxLength={300} autoComplete="address-line1" />
            </Field>
            <Field label={t('বাসা/ফ্ল্যাট, রোড (ঐচ্ছিক)', 'House, flat, road (optional)')}>
              <input value={draft.details} onChange={edit('details')} placeholder={t('যেমন: বাসা ১২, রোড ৫, ৩য় তলা', 'e.g. House 12, Road 5, 3rd floor')} maxLength={120} autoComplete="address-line2" />
            </Field>
            <FormError code={error} />
          </div>
          <div className="sheet-foot">
            <button type="button" className="secondary-button" onClick={onClose}>
              {t('বাতিল', 'Cancel')}
            </button>
            <button type="submit" className="primary-button" disabled={pending} aria-busy={pending}>
              <Check size={17} />
              {pending ? t('অপেক্ষা করুন…', 'Please wait…') : t('সেভ করুন', 'Save')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
