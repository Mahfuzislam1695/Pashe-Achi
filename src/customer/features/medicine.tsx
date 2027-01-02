'use client'

import { calcMedicine, createMedicineOrderSchema, FORM_ERROR_PRIORITY, type MessageCode, pickDeliveryOption, type ScheduleInput, validateForm } from '@/shared'
import { useMutation } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useState } from 'react'

import { AddressField, fromMyLocation } from '@/customer/components/address-field'
import { ServiceBanner } from '@/customer/components/banner'
import { DeliveryHoursNotice, EMPTY_SCHEDULE, ListDelivery } from '@/customer/components/delivery-schedule'
import { type Column, isRowStarted, LineTable, type Row } from '@/customer/components/line-table'
import { BillSummary, ConfirmButton, deliveryAmount, Field, FormError, QuoteNotice, ServiceCard } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { useDraft } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { errorCode, useFreeDelivery, usePlaceOrder, useSession } from '@/customer/lib/queries'

type MedicineDraft = {
  place: string
  mobile: string
  /** The delivery type chosen; null (or one no longer offered) is the default type. */
  deliveryOptionId: string | null
  schedule: ScheduleInput
  prescription: { id: string; name: string } | null
  rows: Row[]
}
const PRIORITY = FORM_ERROR_PRIORITY.medicine
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

export function MedicineScreen() {
  const { t, taka } = useLang()
  const { user, catalog } = useSession()
  const [draft, setDraft] = useDraft<MedicineDraft>('medicine', () => ({
    place: fromMyLocation(user.location),
    mobile: user.mobile,
    deliveryOptionId: null,
    schedule: EMPTY_SCHEDULE,
    prescription: null,
    rows: [{}],
  }))
  const [showError, setShowError] = useState(false)
  const [uploadError, setUploadError] = useState<MessageCode | null>(null)
  const [fileInputKey, setFileInputKey] = useState(0)
  const placeOrder = usePlaceOrder(api.orders.createMedicine)
  // The prescription is uploaded as soon as it is picked; the order then refers to it by id.
  const upload = useMutation({
    mutationFn: api.uploads.prescription,
    onSuccess: file => update({ prescription: { id: file.id, name: file.originalName } }),
    onError: error => setUploadError(errorCode(error)),
  })

  function update(patch: Partial<MedicineDraft>) {
    setDraft(current => ({ ...current, ...patch }))
    if (placeOrder.isError) placeOrder.reset()
  }

  const pickFile = (file: File | undefined) => {
    setUploadError(null)
    if (!file) return
    if (file.size > MAX_UPLOAD_BYTES) return setUploadError('upload.size')
    upload.mutate(file)
  }

  const columns: Column[] = [
    { key: 'name', label: t('ঔষুধের নাম লিখুন', 'Medicine name'), placeholder: 'Napa' },
    { key: 'quantity', label: t('পরিমাণ', 'Quantity'), placeholder: t('1 পাতা', '1 strip') },
    { key: 'company', label: t('কোম্পানীর নাম', 'Company'), placeholder: 'Beximco' },
    { key: 'category', label: t('ক্যাটাগরি', 'Category'), placeholder: t('জ্বর', 'Fever') },
    { key: 'price', label: t('মূল্য', 'Price'), placeholder: '৳', numeric: true, disabled: true },
  ]
  const deliveryOptions = catalog.deliveryOptions.medicine
  const delivery = pickDeliveryOption(deliveryOptions, draft.deliveryOptionId)
  // The customer sends the list (or a prescription) only; staff send the prices (see QuoteNotice). The delivery charge is the chosen type's.
  const bill = calcMedicine(catalog.pricing, [], delivery?.fee)
  const free = useFreeDelivery('medicine', bill.deliveryFee)
  const total = bill.total - free.discount
  const check = validateForm(
    createMedicineOrderSchema,
    {
      address: draft.place,
      contactMobile: draft.mobile,
      deliveryOptionId: delivery?.id,
      freeDelivery: free.discount > 0 || undefined,
      // An এখনই type needs no date or time: the order is for today, now.
      schedule: delivery?.asap ? undefined : draft.schedule,
      prescriptionUploadId: draft.prescription?.id,
      items: draft.rows.filter(isRowStarted).map(row => ({
        name: row.name ?? '',
        quantity: row.quantity ?? '',
        company: row.company ?? '',
        category: row.category ?? '',
      })),
    },
    PRIORITY,
  )
  const error = placeOrder.isError ? errorCode(placeOrder.error, PRIORITY) : showError && !check.success ? check.code : null

  const confirm = () => {
    if (upload.isPending) return
    if (!check.success) return setShowError(true)
    placeOrder.mutate(check.data, {
      onSuccess: () => {
        setDraft(current => ({ ...current, place: fromMyLocation(user.location), deliveryOptionId: null, schedule: EMPTY_SCHEDULE, prescription: null, rows: [{}] }))
        setFileInputKey(key => key + 1)
        setShowError(false)
      },
    })
  }

  return (
    <ServiceCard
      id="medicine"
      banner={<ServiceBanner id="medicine" />}
      summary={
        <>
          <BillSummary
            lines={[
              [t('ঔষুধ মূল্য', 'Medicine cost'), t('পরে জানানো হবে', 'We will send it')],
              [deliveryOptions.length > 1 && delivery ? t(`ডেলিভারী চার্জ (${delivery.name.bn})`, `Delivery charge (${delivery.name.en})`) : t('ডেলিভারী চার্জ', 'Delivery charge'), deliveryAmount(bill.deliveryFee, free.discount)],
            ]}
            totalLabel="Total"
            total={t(`${taka(total)} + ঔষুধের দাম`, `${taka(total)} + medicine`)}
          />
          <QuoteNotice service="medicine" />
          <ConfirmButton error={error} pending={placeOrder.isPending || upload.isPending} onConfirm={confirm} label={t('অর্ডার পাঠান', 'Send order')} />
        </>
      }
    >
      <DeliveryHoursNotice service="medicine" windows={catalog.deliveryHours.medicine} />
      <div className="field-pair">
        <AddressField
          label={t('গ্রহীতার ঠিকানা', "Receiver's address")}
          value={draft.place}
          onChange={place => update({ place })}
        />
        <Field label={t('গ্রহীতার মোবা', "Receiver's mobile")}>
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
      <div className="invoice-upload">
        <input key={fileInputKey} id="prescription" type="file" accept="image/*,.pdf" onChange={e => pickFile(e.target.files?.[0])} />
        <label htmlFor="prescription" aria-busy={upload.isPending}>
          <Upload size={17} />
          <span>
            <strong>{t('* প্রেসক্রিপশন এড করুন', '* Add prescription')}</strong>
            <small>{upload.isPending ? t('আপলোড হচ্ছে…', 'Uploading…') : draft.prescription?.name || t('ছবি বা PDF', 'Photo or PDF')}</small>
          </span>
        </label>
        {uploadError && (
          <div className="upload-error">
            <FormError code={uploadError} />
          </div>
        )}
      </div>
      <LineTable
        template="1.2fr .8fr 1fr .9fr .8fr"
        columns={columns}
        rows={draft.rows}
        onChange={rows => update({ rows })}
        addLabel={t('আরো এড করুন', 'Add more')}
        suggest="medicine"
      />
    </ServiceCard>
  )
}
