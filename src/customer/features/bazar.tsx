'use client'

import { calcBazar, createBazarOrderSchema, FORM_ERROR_PRIORITY, pickDeliveryOption, type ScheduleInput, validateForm } from '@/shared'
import { useEffect, useState } from 'react'

import { AddressField, fromMyLocation } from '@/customer/components/address-field'
import { PromoSlider } from '@/customer/components/banner'
import { BazarTypeSwitch, useBazarType, WholesaleWeight } from '@/customer/components/bazar-type'
import { DeliveryHoursNotice, EMPTY_SCHEDULE, ListDelivery } from '@/customer/components/delivery-schedule'
import { type Column, isRowStarted, LineTable, type Row } from '@/customer/components/line-table'
import { BillSummary, ConfirmButton, deliveryAmount, Field, ServiceCard } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { bazarListKey, type BazarLists, useDraft, useTakeBazarItems } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { rowPrice } from '@/customer/lib/product-rows'
import { errorCode, useFreeDelivery, usePlaceOrder, useSession } from '@/customer/lib/queries'
import { BazarCategories } from './category'

type BazarDraft = {
  /** পাইকারি: the shop, organisation or house the goods go to (owner's request: groceries and restaurants buy most of them). */
  placeName: string
  place: string
  mobile: string
  /** The delivery type chosen; null (or one no longer offered) is the default type. */
  deliveryOptionId: string | null
  schedule: ScheduleInput
  /** The পাইকারি list and the খুচরা one; the switch shows one and keeps the other. */
  lists: BazarLists
}
const PRIORITY = FORM_ERROR_PRIORITY.bazar

export function BazarScreen() {
  const { t, taka } = useLang()
  const { user, catalog } = useSession()
  const [draft, setDraft] = useDraft<BazarDraft>('bazar', () => ({ place: fromMyLocation(user.location), mobile: user.mobile, deliveryOptionId: null, schedule: EMPTY_SCHEDULE, placeName: '', lists: { wholesale: [{}], retail: [{}] } }))
  const [showError, setShowError] = useState(false)
  const placeOrder = usePlaceOrder(api.orders.createBazar)
  const takeItems = useTakeBazarItems()
  const { wholesale, chosen, ask } = useBazarType()
  const list = bazarListKey(wholesale)
  const rows = draft.lists[list]

  // Opened some other way than the menu (a banner, Home, a category) before choosing পাইকারি or খুচরা.
  useEffect(() => {
    if (!chosen) ask()
  }, [])

  // Items picked on Home or a category page (a category, a search, a product with its usual quantity)
  // join their list as new rows, after the filled ones, once the customer has chosen one.
  useEffect(() => {
    if (!chosen) return
    const items = takeItems(wholesale)
    if (items.length) setDraft(current => ({ ...current, lists: { ...current.lists, [list]: [...current.lists[list].filter(isRowStarted), ...items.map((item): Row => ({ ...item }))] } }))
  }, [chosen, wholesale])

  // The other list starts without this one's message.
  useEffect(() => {
    setShowError(false)
    if (placeOrder.isError) placeOrder.reset()
  }, [wholesale])

  const update = (patch: Partial<BazarDraft>) => {
    setDraft(current => ({ ...current, ...patch }))
    if (placeOrder.isError) placeOrder.reset()
  }
  const setRows = (next: Row[]) => update({ lists: { ...draft.lists, [list]: next } })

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
  // rest comes with the staff's price. A পাইকারি list has the products' পাইকারি prices. The delivery
  // charge is the chosen type's.
  const started = rows.filter(isRowStarted)
  const known = started.flatMap(row => {
    const price = rowPrice(row, wholesale)
    return price === null ? [] : [price]
  })
  const priced: 'none' | 'some' | 'all' = known.length === 0 ? 'none' : known.length === started.length ? 'all' : 'some'
  const bill = calcBazar(catalog.pricing, known, delivery?.fee)
  const free = useFreeDelivery('bazar', bill.deliveryFee)
  const total = bill.total - free.discount
  const check = validateForm(
    createBazarOrderSchema,
    {
      wholesale,
      placeName: wholesale ? draft.placeName : undefined,
      address: draft.place,
      contactMobile: draft.mobile,
      deliveryOptionId: delivery?.id,
      freeDelivery: free.discount > 0 || undefined,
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
      // The list that was sent is empty again; the other list, the shop's name and the mobile stay.
      onSuccess: () => {
        setDraft(current => ({ ...current, place: fromMyLocation(user.location), deliveryOptionId: null, schedule: EMPTY_SCHEDULE, lists: { ...current.lists, [list]: [{}] } }))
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
              [deliveryOptions.length > 1 && delivery ? t(`ডেলিভারী খরচ (${delivery.name.bn})`, `Delivery charge (${delivery.name.en})`) : t('ডেলিভারী খরচ', 'Delivery charge'), deliveryAmount(bill.deliveryFee, free.discount)],
            ]}
            totalLabel={t('Total Bill', 'Total bill')}
            total={
              priced === 'all'
                ? total
                : priced === 'some'
                  ? t(`${taka(total)} + বাকি বাজারের দাম`, `${taka(total)} + the rest of the goods`)
                  : t(`${taka(total)} + বাজারের দাম`, `${taka(total)} + goods`)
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
      {wholesale && (
        <Field label={t('দোকান / প্রতিষ্ঠান / বাসার নাম', 'Name of the shop, organisation or house')}>
          <input type="text" autoComplete="organization" maxLength={120} value={draft.placeName} onChange={e => update({ placeName: e.target.value })} placeholder={t('যেমন: মায়ের দোয়া স্টোর', 'e.g. Mayer Doa Store')} />
        </Field>
      )}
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
        // A পাইকারি list's larger amounts ("10 কেজি") and prices ("৳13000") need more of the room.
        template={wholesale ? '1.35fr 1.15fr .85fr .95fr' : '1.7fr .8fr .9fr .8fr'}
        columns={columns}
        // A new table for the other list, so no open suggestion carries over.
        key={list}
        rows={rows}
        onChange={setRows}
        addLabel={t('আরো যোগ করতে ক্লিক করুন', 'Click to add more')}
        suggest="bazar"
        wholesale={wholesale}
      />
      {wholesale && <WholesaleWeight rows={started} />}
    </ServiceCard>
  )
}
