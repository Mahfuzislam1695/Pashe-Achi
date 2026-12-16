'use client'

import { type DeliveryOptionDto, type DeliveryWindow, deliveryHoursNotice, isoDateInBd, type ScheduleInput, type ServiceId } from '@/shared'
import { Clock, Zap } from 'lucide-react'
import { useId, useState } from 'react'

import { useLang } from '@/customer/lib/i18n'
import { Field, InlineField } from './ui'

export const EMPTY_SCHEDULE: ScheduleInput = { date: '', time: '' }

/**
 * ডেলিভারি তারিখ and ডেলিভারি টাইম, required on every service. `inline` matches the parcel screen's
 * label-left rows; shifting passes its own labels (শিফটিং এর তারিখ / সময়).
 */
export function DeliverySchedule({
  value,
  onChange,
  inline = false,
  dateLabel,
  timeLabel,
}: {
  value: ScheduleInput
  onChange: (value: ScheduleInput) => void
  inline?: boolean
  dateLabel?: string
  timeLabel?: string
}) {
  const { t } = useLang()
  const Wrap = inline ? InlineField : Field
  const fields = (
    <>
      <Wrap label={dateLabel ?? t('ডেলিভারি তারিখ', 'Delivery date')}>
        <input type="date" min={isoDateInBd()} value={value.date} onChange={e => onChange({ ...value, date: e.target.value })} />
      </Wrap>
      <Wrap label={timeLabel ?? t('ডেলিভারি টাইম', 'Delivery time')}>
        <input type="time" value={value.time} onChange={e => onChange({ ...value, time: e.target.value })} />
      </Wrap>
    </>
  )
  return inline ? fields : <div className="field-pair even">{fields}</div>
}

/**
 * "কাঁচা বাজার ডেলিভারির সময় সূচী: …", built from the hours set in the admin Catalog, as running
 * text: two copies scroll left in a loop. Hover or a tap pauses it; reduced motion shows it still.
 * Nothing when the service takes any time.
 */
export function DeliveryHoursNotice({ service, windows, className }: { service: ServiceId; windows: readonly DeliveryWindow[]; className?: string }) {
  const { text } = useLang()
  const [paused, setPaused] = useState(false)
  const notice = deliveryHoursNotice(service, windows)
  if (!notice) return null
  const sentence = text(notice)
  // The same speed for any length: about 6 characters a second.
  const duration = `${Math.max(8, Math.round(sentence.length / 6))}s`
  return (
    <p className={['notice notice-ticker', paused && 'paused', className].filter(Boolean).join(' ')} onClick={() => setPaused(!paused)}>
      <Clock size={16} />
      <span className="ticker-window">
        <span className="ticker-track" style={{ '--ticker-duration': duration } as React.CSSProperties}>
          <span>{sentence}</span>
          <span aria-hidden="true">{sentence}</span>
        </span>
      </span>
    </p>
  )
}

/**
 * ডেলিভারির ধরন: the delivery types staff made in Catalog for the service (নরমাল, ইমার্জেন্সি, …), as
 * radio cards with their charge; an এখনই type is marked. Nothing when there is no choice to make.
 */
export function DeliveryOptionPicker({ options, value, onChange }: { options: readonly DeliveryOptionDto[]; value: DeliveryOptionDto | undefined; onChange: (id: string) => void }) {
  const { t, text, taka } = useLang()
  const name = useId()
  if (options.length < 2) return null
  return (
    <fieldset className="delivery-options">
      <legend>{t('ডেলিভারির ধরন', 'Delivery type')}</legend>
      <div className="delivery-option-list">
        {options.map(option => {
          const selected = option.id === value?.id
          const Icon = option.asap ? Zap : Clock
          return (
            <label key={option.id} className={['delivery-option', selected && 'selected', option.asap && 'asap'].filter(Boolean).join(' ')}>
              <input type="radio" name={name} value={option.id} checked={selected} onChange={() => onChange(option.id)} />
              <Icon size={17} aria-hidden="true" />
              <span className="delivery-option-text">
                <strong>{text(option.name)}</strong>
                <small>{option.asap ? t('এখনই, যত দ্রুত সম্ভব', 'Now, as soon as possible') : t('তারিখ ও সময় বেছে নিন', 'Pick a date and time')}</small>
              </span>
              <span className="delivery-option-fee">{taka(option.fee)}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/**
 * The bazar and medicine forms' delivery: the type, then the date and time, or for an এখনই type a
 * note that it comes as soon as possible (the order gets today and the time it is sent).
 */
export function ListDelivery({
  options,
  option,
  onOption,
  schedule,
  onSchedule,
}: {
  options: readonly DeliveryOptionDto[]
  option: DeliveryOptionDto | undefined
  onOption: (id: string) => void
  schedule: ScheduleInput
  onSchedule: (value: ScheduleInput) => void
}) {
  const { t } = useLang()
  return (
    <>
      <DeliveryOptionPicker options={options} value={option} onChange={onOption} />
      {option?.asap ? (
        <p className="delivery-asap" role="status">
          <Zap size={16} aria-hidden="true" />
          {t('যত দ্রুত সম্ভব ডেলিভারি করা হবে। তারিখ ও সময় দিতে হবে না।', 'We will deliver as soon as possible. No date or time needed.')}
        </p>
      ) : (
        <DeliverySchedule value={schedule} onChange={onSchedule} />
      )}
    </>
  )
}
