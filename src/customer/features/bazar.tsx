'use client'

import { calcBazar, createBazarOrderSchema, FORM_ERROR_PRIORITY, pickDeliveryOption, type ScheduleInput, validateForm } from '@/shared'
import { useEffect, useState } from 'react'

import { AddressField, addressPin, addressText, type AddressValue, fromMyLocation } from '@/customer/components/address-field'
import { PromoSlider } from '@/customer/components/banner'
import { BazarTypeSwitch, useBazarType, WholesaleWeight } from '@/customer/components/bazar-type'
import { DeliveryHoursNotice, EMPTY_SCHEDULE, ListDelivery } from '@/customer/components/delivery-schedule'
import { type Column, isRowStarted, LineTable, type Row } from '@/customer/components/line-table'
import { BillSummary, ConfirmButton, Field, ServiceCard } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { useDraft, useTakeBazarItems } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { rowPrice } from '@/customer/lib/product-rows'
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
  const { wholesale, chosen, ask } = useBazarType()

  // Opened some other way than the menu (a banner, Home, a category) before choosing পাইকারি or খুচরা.
  useEffect(() => {
    if (!chosen) ask()
  }, [])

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
    { key: 'quantity', label: t('পরিমাণ', 'Quantity'), placeholder: wholesale ? t('10 কেজি', '10 kg') : t('1 কেজি', '1 kg') },
    { key: 'variety', label: t('জাত বা ধরণ', 'Variety / type'), placeholder: t('দেশি', 'Local'), optional: true },
    { key: 'price', label: t('দর', 'Price'), placeholder: '৳', numeric: true, disabled: true },
  ]
  const deliveryOptions = catalog.deliveryOptions.bazar
  const delivery = pickDeliveryOption(deliveryOptions, draft.deliveryOptionId)
  // The customer sends the list; staff send the prices. A row picked from the products shows its
  // price (the variety's price times the amount), so the bill adds those up as an estimate, and the
  // rest comes with the staff's price. The products' prices are retail ones, so a পাইকারি list shows
  // none: staff price all of it. The delivery charge is the chosen type's.
  const started = draft.rows.filter(isRowStarted)
  const known = started.flatMap(row => {
    const price = wholesale ? null : rowPrice(row)
    return price === null ? [] : [price]
  })
  const priced: 'none' | 'some' | 'all' = known.length === 0 ? 'none' : known.length === started.length ? 'all' : 'some'
  const bill = calcBazar(catalog.pricing, known, delivery?.fee)
  const check = validateForm(
    createBazarOrderSchema,
    {
      wholesale,
      address: addressText(draft.place),
      addressPin: addressPin(draft.place),
      contactMobile: draft.mobile,
      deliveryOptionId: delivery?.id,
      // An এখনই type needs no date or time: the order is for today, now.
      schedule: delivery?.asap ? undefined : draft.schedule,
      items: started.map(row => ({
        name: row.name ?? '',
        quantity: row.quantity ?? '',
        variety: row.variety || undefined,
        productId: row.productId || undefined,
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
              priced === 'none'
                ? [t('সর্বমোট বাজারের দাম', 'Total bazar cost'), t('পরে জানানো হবে', 'We will send it')]
                : [
                    t('সর্বমোট বাজারের দাম (আনুমানিক)', 'Total bazar cost (approx.)'),
                    priced === 'all' ? bill.itemsTotal : t(`${taka(bill.itemsTotal)} + বাকিগুলো পরে`, `${taka(bill.itemsTotal)} + the rest later`),
                  ],
              [t('বাজার ক্রয় বাবদ মজুরী', 'Shopping fee'), bill.serviceFee],
              [deliveryOptions.length > 1 && delivery ? t(`ডেলিভারী খরচ (${delivery.name.bn})`, `Delivery charge (${delivery.name.en})`) : t('ডেলিভারী খরচ', 'Delivery charge'), bill.deliveryFee],
            ]}
            totalLabel={t('Total Bill', 'Total bill')}
            total={
              priced === 'all'
                ? bill.total
                : priced === 'some'
                  ? t(`${taka(bill.total)} + বাকি বাজারের দাম`, `${taka(bill.total)} + the rest of the goods`)
                  : t(`${taka(bill.total)} + বাজারের দাম`, `${taka(bill.total)} + goods`)
            }
          />
          <ConfirmButton error={error} pending={placeOrder.isPending} onConfirm={confirm} label={t('অর্ডার পাঠান', 'Send order')} />
        </>
      }
    >
      <BazarTypeSwitch
        onChange={() => {
          if (placeOrder.isError) placeOrder.reset()
        }}
      />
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
        // A পাইকারি list has no prices, so its larger amounts ("10 কেজি") get the room.
        template={wholesale ? '1.5fr 1.15fr .9fr .6fr' : '1.7fr .8fr .9fr .8fr'}
        columns={columns}
        rows={draft.rows}
        onChange={rows => update({ rows })}
        addLabel={t('আরো যোগ করতে ক্লিক করুন', 'Click to add more')}
        suggest="bazar"
        wholesale={wholesale}
      />
      {wholesale && <WholesaleWeight rows={started} />}
    </ServiceCard>
  )
}
