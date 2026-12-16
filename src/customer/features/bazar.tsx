'use client'

import { calcBazar, createBazarOrderSchema, FORM_ERROR_PRIORITY, pickDeliveryOption, type ScheduleInput, validateForm } from '@/shared'
import { useEffect, useState } from 'react'

import { AddressField, addressPin, addressText, type AddressValue, fromMyLocation } from '@/customer/components/address-field'
import { PromoSlider } from '@/customer/components/banner'
import { DeliveryHoursNotice, EMPTY_SCHEDULE, ListDelivery } from '@/customer/components/delivery-schedule'
import { type Column, isRowStarted, LineTable, type Row } from '@/customer/components/line-table'
import { BillSummary, ConfirmButton, Field, QuoteNotice, ServiceCard } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { useDraft, useTakeBazarItems } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { errorCode, usePlaceOrder, useSession } from '@/customer/lib/queries'
import { BazarCategories } from './category'

/** `deliveryOptionId`: the delivery type chosen; null (or one no longer offered) is the default type. */
type BazarDraft = { place: AddressValue; mobile: string; deliveryOptionId: string | null; schedule: ScheduleInput; rows: Row[] }
const PRIORITY = FORM_ERROR_PRIORITY.bazar

export function BazarScreen() {
  const { t, taka } = useLang()
  const { user, catalog } = useSession()
  const [draft, setDraft] = useDraft<BazarDraft>('bazar', () => ({ place: fromMyLocation(user.location), mobile: user.mobile, deliveryOptionId: null, schedule: EMPTY_SCHEDULE, rows: [{}] }))
  const [showError, setShowError] = useState(false)
  const placeOrder = usePlaceOrder(api.orders.createBazar)
  const takeItems = useTakeBazarItems()

  // Items picked on Home or a category page (a category, a search, a product with its usual quantity)
  // join the list as new rows, after the filled ones.
  useEffect(() => {
    const items = takeItems()
    if (items.length) setDraft(current => ({ ...current, rows: [...current.rows.filter(isRowStarted), ...items.map((item): Row => ({ ...item }))] }))
  }, [])

  const update = (patch: Partial<BazarDraft>) => {
    setDraft(current => ({ ...current, ...patch }))
    if (placeOrder.isError) placeOrder.reset()
  }

  const columns: Column[] = [
    { key: 'name', label: t('কাঁচা বাজারের লিস্ট লিখুন', 'Bazar list item'), placeholder: t('আলু', 'Potatoes') },
    { key: 'quantity', label: t('পরিমাণ', 'Quantity'), placeholder: t('1 কেজি', '1 kg') },
    { key: 'variety', label: t('জাত বা ধরণ', 'Variety / type'), placeholder: t('দেশি', 'Local'), optional: true },
    { key: 'price', label: t('দর', 'Price'), placeholder: '৳', numeric: true, disabled: true },
  ]
  const deliveryOptions = catalog.deliveryOptions.bazar
  const delivery = pickDeliveryOption(deliveryOptions, draft.deliveryOptionId)
  // The customer sends the list only; staff send the prices (see QuoteNotice). The delivery charge is the chosen type's.
  const bill = calcBazar(catalog.pricing, [], delivery?.fee)
  const check = validateForm(
    createBazarOrderSchema,
    {
      address: addressText(draft.place),
      addressPin: addressPin(draft.place),
      contactMobile: draft.mobile,
      deliveryOptionId: delivery?.id,
      // An এখনই type needs no date or time: the order is for today, now.
      schedule: delivery?.asap ? undefined : draft.schedule,
      items: draft.rows.filter(isRowStarted).map(row => ({
        name: row.name ?? '',
        quantity: row.quantity ?? '',
        variety: row.variety || undefined,
      })),
    },
    PRIORITY,
  )
  const error = placeOrder.isError ? errorCode(placeOrder.error, PRIORITY) : showError && !check.success ? check.code : null

  const confirm = () => {
    if (!check.success) return setShowError(true)
    placeOrder.mutate(check.data, {
      onSuccess: () => {
        setDraft(current => ({ ...current, place: fromMyLocation(user.location), deliveryOptionId: null, schedule: EMPTY_SCHEDULE, rows: [{}] }))
        setShowError(false)
      },
    })
  }

  return (
    <ServiceCard
      id="bazar"
      banner={<PromoSlider current="bazar" />}
      summary={
        <>
          <BillSummary
            lines={[
              [t('সর্বমোট বাজারের দাম', 'Total bazar cost'), t('পরে জানানো হবে', 'We will send it')],
              [t('বাজার ক্রয় বাবদ মজুরী', 'Shopping fee'), bill.serviceFee],
              [deliveryOptions.length > 1 && delivery ? t(`ডেলিভারী খরচ (${delivery.name.bn})`, `Delivery charge (${delivery.name.en})`) : t('ডেলিভারী খরচ', 'Delivery charge'), bill.deliveryFee],
            ]}
            totalLabel={t('Total Bill', 'Total bill')}
            total={t(`${taka(bill.total)} + বাজারের দাম`, `${taka(bill.total)} + goods`)}
          />
          <QuoteNotice service="bazar" />
          <ConfirmButton error={error} pending={placeOrder.isPending} onConfirm={confirm} label={t('অর্ডার পাঠান', 'Send order')} />
        </>
      }
    >
      <DeliveryHoursNotice service="bazar" windows={catalog.deliveryHours.bazar} />
      <div className="field-pair">
        <AddressField
          label={t('পার্সেল ডেলিভারি ঠিকানা', 'Parcel delivery address')}
          value={draft.place}
          onChange={place => update({ place })}
        />
        <Field label={t('পার্সেল গ্রহীতার মোবাইল', "Parcel receiver's mobile")}>
          <input type="tel" inputMode="tel" value={draft.mobile} onChange={e => update({ mobile: e.target.value })} placeholder="01XXXXXXXXX" />
        </Field>
      </div>
      <ListDelivery
        options={deliveryOptions}
        option={delivery}
        onOption={deliveryOptionId => update({ deliveryOptionId })}
        schedule={draft.schedule}
        onSchedule={schedule => update({ schedule })}
      />
      <BazarCategories />
      <LineTable
        template="1.7fr .8fr .9fr .8fr"
        columns={columns}
        rows={draft.rows}
        onChange={rows => update({ rows })}
        addLabel={t('আরো যোগ করতে ক্লিক করুন', 'Click to add more')}
        suggest="bazar"
      />
    </ServiceCard>
  )
}
