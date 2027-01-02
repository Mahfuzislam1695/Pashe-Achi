'use client'

import { calcLpg, createLpgOrderSchema, FORM_ERROR_PRIORITY, pickDeliveryOption, type ScheduleInput, validateForm } from '@/shared'
import { Info } from 'lucide-react'
import { useState } from 'react'

import { AddressField, fromMyLocation } from '@/customer/components/address-field'
import { ServiceBanner } from '@/customer/components/banner'
import { DeliveryHoursNotice, EMPTY_SCHEDULE, ListDelivery } from '@/customer/components/delivery-schedule'
import { type AccessoryRows, EMPTY_CYLINDER, EMPTY_GAS, type GasRow, LpgTable, useLpgChoices } from '@/customer/components/lpg-table'
import { BillSummary, ConfirmButton, deliveryAmount, Field, FormError, LoadingNote, ServiceCard } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { useDraft } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { errorCode, useFreeDelivery, useLpgProducts, usePlaceOrder, useSession } from '@/customer/lib/queries'

type LpgDraft = {
  place: string
  mobile: string
  /** The delivery type chosen; null (or one no longer offered) is the default type. */
  deliveryOptionId: string | null
  schedule: ScheduleInput
  gas: GasRow[]
  cylinder: GasRow
  accessories: AccessoryRows
}
const PRIORITY = FORM_ERROR_PRIORITY.lpg

/**
 * LPG: gas refills, new cylinders and accessories at their exact prices, so the bill on the screen is the bill of
 * the order (no quote to wait for). The order carries that total; if staff changed a price meanwhile
 * the API refuses it, and usePlaceOrder loads the new prices for the customer to check.
 */
export function LpgScreen() {
  const { t } = useLang()
  const { user, catalog } = useSession()
  const products = useLpgProducts()
  const [draft, setDraft] = useDraft<LpgDraft>('lpg', () => ({
    place: fromMyLocation(user.location),
    mobile: user.mobile,
    deliveryOptionId: null,
    schedule: EMPTY_SCHEDULE,
    gas: EMPTY_GAS,
    cylinder: EMPTY_CYLINDER,
    accessories: {},
  }))
  const [showError, setShowError] = useState(false)
  const placeOrder = usePlaceOrder(api.orders.createLpg)

  const update = (patch: Partial<LpgDraft>) => {
    setDraft(current => ({ ...current, ...patch }))
    if (placeOrder.isError) placeOrder.reset()
  }

  const { picks, ...table } = useLpgChoices(products.data, draft.gas, draft.cylinder, draft.accessories)
  const { gas, cylinders, accessories } = table
  const deliveryOptions = catalog.deliveryOptions.lpg
  const delivery = pickDeliveryOption(deliveryOptions, draft.deliveryOptionId)
  const bill = calcLpg(
    catalog.pricing,
    picks.map(({ choice, count }) => ({ unitPrice: choice.unitPrice, count })),
    delivery?.fee,
  )
  const free = useFreeDelivery('lpg', bill.deliveryFee)
  const total = bill.total - free.discount
  const check = validateForm(
    createLpgOrderSchema,
    {
      address: draft.place,
      contactMobile: draft.mobile,
      deliveryOptionId: delivery?.id,
      freeDelivery: free.discount > 0 || undefined,
      // An এখনই type needs no date or time: the order is for today, now.
      schedule: delivery?.asap ? undefined : draft.schedule,
      items: picks.map(({ choice, count }) => ({ productId: choice.productId, variety: choice.variety ?? undefined, count, ...(choice.newCylinder ? { newCylinder: true } : {}) })),
      total,
    },
    PRIORITY,
  )
  const error = placeOrder.isError ? errorCode(placeOrder.error, PRIORITY) : showError && !check.success ? check.code : null

  const confirm = () => {
    if (!check.success) return setShowError(true)
    placeOrder.mutate(check.data, {
      onSuccess: () => {
        setDraft(current => ({ ...current, place: fromMyLocation(user.location), deliveryOptionId: null, schedule: EMPTY_SCHEDULE, gas: EMPTY_GAS, cylinder: EMPTY_CYLINDER, accessories: {} }))
        setShowError(false)
      },
    })
  }

  const banner = <ServiceBanner id="lpg" />
  if (!products.data) {
    return (
      <ServiceCard id="lpg" banner={banner}>
        {products.isError ? (
          <div className="confirm">
            <FormError code={errorCode(products.error)} />
            <button type="button" className="secondary-button" onClick={() => void products.refetch()}>
              {t('আবার চেষ্টা করুন', 'Try again')}
            </button>
          </div>
        ) : (
          <LoadingNote />
        )}
      </ServiceCard>
    )
  }
  if (!gas.length && !accessories.length) {
    return (
      <ServiceCard id="lpg" banner={banner}>
        <p className="empty-note">
          {t('LPG-র দামের তালিকা শীঘ্রই আসছে। এখনই লাগলে নিচের Chat বা Call থেকে আমাদের জানান।', 'The LPG price list is coming soon. If you need gas now, tell us with Chat or Call below.')}
        </p>
      </ServiceCard>
    )
  }

  return (
    <ServiceCard
      id="lpg"
      banner={banner}
      summary={
        <>
          <BillSummary
            lines={[
              [t('LPG মূল্য', 'LPG cost'), bill.itemsTotal],
              [deliveryOptions.length > 1 && delivery ? t(`ডেলিভারী খরচ (${delivery.name.bn})`, `Delivery charge (${delivery.name.en})`) : t('ডেলিভারী খরচ', 'Delivery charge'), deliveryAmount(bill.deliveryFee, free.discount)],
            ]}
            totalLabel={t('Total Bill', 'Total bill')}
            total={total}
          />
          {/* After a refused price the button waits for the new prices, so nobody confirms the old bill twice. */}
          <ConfirmButton error={error} pending={placeOrder.isPending || (placeOrder.isError && (products.isFetching || free.refreshing))} onConfirm={confirm} />
        </>
      }
    >
      <DeliveryHoursNotice service="lpg" windows={catalog.deliveryHours.lpg} />
      <div className="field-pair">
        <AddressField label={t('ডেলিভারি ঠিকানা', 'Delivery address')} value={draft.place} onChange={place => update({ place })} />
        <Field label={t('গ্রহীতার মোবাইল', "Receiver's mobile")}>
          <input type="tel" inputMode="tel" value={draft.mobile} onChange={event => update({ mobile: event.target.value })} placeholder="01XXXXXXXXX" />
        </Field>
      </div>
      <ListDelivery
        options={deliveryOptions}
        option={delivery}
        onOption={deliveryOptionId => update({ deliveryOptionId })}
        schedule={draft.schedule}
        onSchedule={schedule => update({ schedule })}
      />
      {gas.length > 0 && (
        <p className="lpg-note">
          <Info size={16} aria-hidden="true" />
          <span>
            {t('গ্যাসের দাম রিফিলের: ডেলিভারির সময় খালি সিলিন্ডার ফেরত দিতে হবে।', 'Gas prices are for a refill: hand back an empty cylinder at delivery.')}
            {cylinders.length > 0 && ` ${t('খালি সিলিন্ডার না থাকলে নতুন সিলিন্ডার নিন, দাম গ্যাসসহ।', 'No empty cylinder? Take a new one; its price includes the gas.')}`}
          </span>
        </p>
      )}
      <LpgTable
        {...table}
        cylinderRow={draft.cylinder}
        accessoryRows={draft.accessories}
        onGasRows={next => update({ gas: next })}
        onCylinderRow={next => update({ cylinder: next })}
        onAccessoryRows={next => update({ accessories: next })}
      />
    </ServiceCard>
  )
}
