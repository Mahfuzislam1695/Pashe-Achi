'use client'

import { APP_LOGO, APP_NAME, ASAP_LABEL, DEVELOPED_BY, DEVELOPER, FREE_DELIVERY_LABEL, isAwaitingPrice, ORDER_STATUS_LABELS, type OrderDetail, orderServiceLabel } from '@/shared'
import { CodeXml } from 'lucide-react'

import { FixedLang, useLang } from '@/admin/lib/i18n'
import { cn } from '@/admin/lib/utils'
import { BrandText } from './app-name'

type SlipProps = { order: OrderDetail; supportPhone: string | null; ref?: React.Ref<HTMLDivElement> }

/**
 * The order slip the rider hands the customer: an A5 sheet, always in Bangla (the customer reads it),
 * whatever language the panel is in. `slip-pdf.ts` turns it into a PDF; the slip page prints it.
 * Rows that must stay whole carry `data-slip-row`, so a long list is cut between them.
 */
export function OrderSlip(props: SlipProps) {
  return (
    <FixedLang lang="bn">
      <Sheet {...props} />
    </FixedLang>
  )
}

function Sheet({ order, supportPhone, ref }: SlipProps) {
  const { t, text, taka, digits, formatDate } = useLang()
  const awaitingPrice = isAwaitingPrice(order.service, order.status)
  const cancelled = order.status === 'CANCELLED'
  // Amounts in Latin digits, as everywhere; the date with its year, since the slip is kept.
  const placedAt = new Date(order.createdAt).toLocaleString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' })
  const detail = (label: string, value: React.ReactNode) => (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </>
  )

  return (
    <div
      ref={ref}
      lang="bn"
      className="mx-auto flex min-h-[210mm] w-[148mm] flex-col bg-white p-[10mm] text-[12px] leading-snug text-ink shadow-card [print-color-adjust:exact] print:min-h-0 print:w-full print:p-0 print:shadow-none"
    >
      <header className="flex items-start justify-between gap-4 border-b-2 border-navy pb-3">
        <div className="flex items-center gap-2.5">
          <img src={APP_LOGO} alt="" className="size-12 object-contain" />
          <div className="leading-tight">
            <strong className="block text-[17px] font-bold text-navy">
              <BrandText text={APP_NAME.bn} />
            </strong>
            <span className="text-[11.5px] font-semibold text-brand-700">{t('অর্ডার স্লিপ', 'Order slip')}</span>
          </div>
        </div>
        <div className="text-right leading-tight">
          <p className="text-[20px] font-bold text-navy tabular-nums">{order.code}</p>
          <p className="mt-0.5 text-[11px] text-muted">{placedAt}</p>
          <p
            className={cn(
              'mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
              cancelled ? 'bg-danger-soft text-danger-ink ring-danger/40' : 'bg-canvas text-ink ring-line',
            )}
          >
            {text(ORDER_STATUS_LABELS[order.status])}
          </p>
        </div>
      </header>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        {detail(t('সেবা', 'Service'), text(orderServiceLabel(order)))}
        {order.customer && detail(t('গ্রাহক', 'Customer'), order.customer.name)}
        {detail(t('মোবাইল', 'Mobile'), <span className="tabular-nums">{order.contactMobile}</span>)}
        {order.placeName && detail(t('প্রতিষ্ঠান', 'Shop / place'), <strong className="font-semibold">{order.placeName}</strong>)}
        {order.address && detail(t('ঠিকানা', 'Address'), order.address)}
        {detail(
          order.service === 'shifting' ? t('শিফটিং এর সময়', 'Shifting time') : t('ডেলিভারি', 'Delivery'),
          <>
            {order.delivery && <strong className="mr-1.5 font-semibold">{text(order.delivery.name)} ·</strong>}
            {order.delivery?.asap ? text(ASAP_LABEL) : `${formatDate(order.scheduledDate)} · ${order.scheduledTime}`}
          </>,
        )}
        {order.shifting && (
          <>
            {detail('Loading Area', `${order.shifting.loadingArea} · ${t('ফ্লোর', 'floor')} ${order.shifting.loadingFloor}`)}
            {detail('Unloading Area', `${order.shifting.unloadingArea} · ${t('ফ্লোর', 'floor')} ${order.shifting.unloadingFloor}`)}
            {detail(t('গাড়ী', 'Vehicle'), text(order.shifting.vehicleName))}
            {detail(t('লেবার', 'Labourers'), t(`${order.shifting.labourers} জন`, `${order.shifting.labourers}`))}
          </>
        )}
        {order.parcel && (
          <>
            {detail(t('পণ্য', 'Product'), `${order.parcel.product}${order.parcel.weight ? ` · ${order.parcel.weight}` : ''}`)}
            {detail(t('গ্রহণ', 'Pickup'), order.parcel.pickupAddress)}
            {detail(t('পৌঁছানো', 'Drop-off'), order.parcel.dropoffAddress)}
            {detail(t('গ্রহীতা', 'Receiver'), <span className="tabular-nums">{order.parcel.receiverMobile}</span>)}
          </>
        )}
        {order.note && detail(t('নোট', 'Note'), order.note)}
      </dl>

      {order.items.length > 0 && (
        <table className="mt-4 w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="bg-canvas text-left">
              <th className="w-9 border-y border-line px-2 py-1.5 font-semibold">{t('ক্রম', 'No.')}</th>
              <th className="border-y border-line px-2 py-1.5 font-semibold">{t('নাম', 'Name')}</th>
              <th className="border-y border-line px-2 py-1.5 font-semibold">{t('পরিমাণ', 'Quantity')}</th>
              <th className="border-y border-line px-2 py-1.5 font-semibold">
                {order.service === 'medicine' ? t('কোম্পানী · ক্যাটাগরি', 'Company · category') : order.service === 'lpg' ? t('সাইজ', 'Size') : t('জাত বা ধরণ', 'Variety')}
              </th>
              <th className="border-y border-line px-2 py-1.5 text-right font-semibold">{t('দাম', 'Price')}</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={item.id} data-slip-row className="break-inside-avoid align-top">
                <td className="border-b border-line px-2 py-1.5 text-muted">{digits(index + 1)}</td>
                <td className="border-b border-line px-2 py-1.5 font-medium">{item.name}</td>
                <td className="border-b border-line px-2 py-1.5">
                  {item.quantity}
                  {item.unitPrice !== null && ` × ${taka(item.unitPrice)}`}
                </td>
                <td className="border-b border-line px-2 py-1.5 text-muted">{[item.variety, item.company, item.category].filter(Boolean).join(' · ') || '—'}</td>
                <td className="border-b border-line px-2 py-1.5 text-right whitespace-nowrap tabular-nums">{item.price === null ? '—' : taka(item.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div data-slip-row className="mt-4 ml-auto w-full max-w-[85mm] break-inside-avoid">
        <dl className="grid gap-1">
          {billLines(order, { t, text, taka }, awaitingPrice).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right whitespace-nowrap tabular-nums">{value}</dd>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-3 border-t-2 border-ink pt-1.5 text-[14px] font-bold">
            <dt>{t('Total Bill', 'Total bill')}</dt>
            <dd className="text-right whitespace-nowrap tabular-nums">
              {awaitingPrice ? `${taka(order.total)} + ${order.service === 'shifting' ? t('গাড়ী ভাড়া', 'vehicle rent') : t('পণ্যের দাম', 'items')}` : taka(order.total)}
            </dd>
          </div>
        </dl>
      </div>

      <footer data-slip-row className="mt-auto break-inside-avoid pt-[14mm]">
        <div className="grid grid-cols-2 gap-[14mm] text-center text-[11px] text-muted">
          <p className="border-t border-ink pt-1">{t('গ্রাহকের স্বাক্ষর', "Customer's signature")}</p>
          <p className="border-t border-ink pt-1">{t('ডেলিভারিম্যানের স্বাক্ষর', "Delivery person's signature")}</p>
        </div>
        <p className="mt-4 border-t border-line pt-2 text-center text-[11px] text-muted">
          {t('ধন্যবাদ', 'Thank you')} · <BrandText text={APP_NAME.bn} />
          {supportPhone && (
            <>
              {' · '}
              {t('হেল্পলাইন', 'Help line')} <span className="font-semibold text-ink tabular-nums">{supportPhone}</span>
            </>
          )}
        </p>
        {/* The developer credit, as in the panel's sidebar; in the PDF it links to the site (data-slip-link). */}
        <div className="mt-2.5 flex justify-center">
          <span data-slip-link={DEVELOPER.url} className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-[11px] whitespace-nowrap text-muted">
            <CodeXml className="size-3.5 text-teal-ink" aria-hidden />
            <span>{text(DEVELOPED_BY)}</span>
            <strong className="bg-linear-to-r from-teal-ink to-brand-600 bg-clip-text text-[12px] font-bold text-transparent">{DEVELOPER.name}</strong>
            <span>· {DEVELOPER.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
          </span>
        </div>
      </footer>
    </div>
  )
}

type Words = Pick<ReturnType<typeof useLang>, 't' | 'text' | 'taka'>

/** The bill's lines, worded as on the customer's order page; the delivery charge names its type. */
function billLines(order: OrderDetail, { t, text, taka }: Words, awaitingPrice: boolean): [string, string][] {
  const goods = awaitingPrice ? t('দাম দেওয়া হয়নি', 'Not priced yet') : taka(order.itemsTotal)
  const deliveryType = order.delivery ? ` (${text(order.delivery.name)})` : ''
  // With a free delivery: the whole charge, then what it takes off.
  const delivery = (label: string): [string, string][] => [
    [label, taka(order.deliveryFee + order.deliveryDiscount)],
    ...(order.deliveryDiscount > 0 ? [[text(FREE_DELIVERY_LABEL), `−${taka(order.deliveryDiscount)}`] satisfies [string, string]] : []),
  ]
  switch (order.service) {
    case 'bazar':
      return [
        [t('সর্বমোট বাজারের দাম', 'Total bazar cost'), goods],
        [t('বাজার ক্রয় বাবদ মজুরী', 'Shopping fee'), taka(order.serviceFee)],
        ...delivery(t('ডেলিভারী খরচ', 'Delivery charge') + deliveryType),
      ]
    case 'medicine':
      return [
        [t('ঔষুধ মূল্য', 'Medicine cost'), goods],
        ...delivery(t('ডেলিভারী চার্জ', 'Delivery charge') + deliveryType),
      ]
    case 'shifting':
      return [
        [t('গাড়ী ভাড়া', 'Vehicle rent'), goods],
        [t('লেবার ও ফ্লোর', 'Labour and floors'), taka(order.serviceFee)],
      ]
    case 'parcel':
      return delivery(t('ডেলিভারী খরচ', 'Delivery charge'))
    case 'lpg':
      return [
        [t('LPG মূল্য', 'LPG cost'), goods],
        ...delivery(t('ডেলিভারী খরচ', 'Delivery charge') + deliveryType),
      ]
  }
}
