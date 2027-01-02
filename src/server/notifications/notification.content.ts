import { ASAP_LABEL, isQuotedService, ORDER_STATUS_LABELS, type OrderStatus, orderCode, orderServiceLabel, type ServiceId, type Text } from '@/shared'

import type { FreeDeliveryGrantedEvent, ReferralJoinedEvent, ReferralQualifiedEvent } from '../common/domain-events'
import type { NotificationContent } from './notification.mapper'

// What each order notification says. Plain functions (no Nest), so the demo seed writes exactly
// the same wording as the live listener.

interface OrderRef {
  id: string
  number: number
  service: ServiceId
  itemsTotal: number
  serviceFee: number
  deliveryFee: number
  /** What a free delivery took off the delivery charge. */
  deliveryDiscount?: number
  total: number
  scheduledDate: Date
  scheduledTime: string
  /** Bazar and medicine: the delivery type's names then, and whether it was এখনই. */
  deliveryOptionBn?: string | null
  deliveryOptionEn?: string | null
  deliveryAsap?: boolean
  /** Bazar: পাইকারি rather than খুচরা. */
  wholesale?: boolean
  user: { name: string }
}

/** The order's delivery type as staff read it: "ইমার্জেন্সি (এখনই)"; null without one. */
function deliveryType(order: OrderRef): Text | null {
  if (!order.deliveryOptionBn) return null
  const en = order.deliveryOptionEn || order.deliveryOptionBn
  return order.deliveryAsap ? { bn: `${order.deliveryOptionBn} (এখনই)`, en: `${en} (ASAP)` } : { bn: order.deliveryOptionBn, en }
}

/** A bill before a quote: the fees the customer saw when ordering, or the last quote. */
export interface PreviousBill {
  serviceFee: number
  deliveryFee: number
  total: number
}

const GOODS: Partial<Record<ServiceId, Text>> = {
  bazar: { bn: 'বাজার', en: 'Bazar' },
  medicine: { bn: 'ঔষুধ', en: 'Medicines' },
  shifting: { bn: 'গাড়ী ভাড়া', en: 'Vehicle' },
}
/** The service fee in a breakdown: bazar's shopping fee, shifting's labour and floors. */
const SERVICE_FEE: Partial<Record<ServiceId, Text>> = { shifting: { bn: 'লেবার ও ফ্লোর', en: 'labour and floors' } }
const FEE_LABELS: Record<'serviceFee' | 'deliveryFee', Text> = {
  serviceFee: { bn: 'বাজার ক্রয় বাবদ মজুরী', en: 'Shopping fee' },
  deliveryFee: { bn: 'ডেলিভারী খরচ', en: 'Delivery charge' },
}

/** Sentences joined with the language's full stop; a sentence that already ends in one keeps it. */
const sentences = (parts: (string | null | undefined)[], stop: string) =>
  parts
    .map(part => part?.trim())
    .filter(Boolean)
    .map(part => (/[।.!?]$/.test(part!) ? part : `${part}${stop}`))
    .join(' ')

/**
 * "বাজার 610 + মজুরী 150 + ডেলিভারী 120 = মোট 880 টাকা", or for shifting "গাড়ী ভাড়া 1500 + লেবার ও
 * ফ্লোর 220 = মোট 1720 টাকা" (a fee of 0 is left out). A delivery a free delivery paid for reads "ডেলিভারী ফ্রি".
 */
export function billBreakdown(order: Pick<OrderRef, 'service' | 'itemsTotal' | 'serviceFee' | 'deliveryFee' | 'deliveryDiscount' | 'total'>): Text {
  const goods = GOODS[order.service] ?? { bn: 'পণ্য', en: 'Items' }
  const fee = SERVICE_FEE[order.service] ?? { bn: 'মজুরী', en: 'shopping fee' }
  const bn = [`${goods.bn} ${order.itemsTotal}`, order.serviceFee ? `${fee.bn} ${order.serviceFee}` : null, order.deliveryFee ? `ডেলিভারী ${order.deliveryFee}` : order.deliveryDiscount ? 'ডেলিভারী ফ্রি' : null]
  const en = [`${goods.en} Tk ${order.itemsTotal}`, order.serviceFee ? `${fee.en} Tk ${order.serviceFee}` : null, order.deliveryFee ? `delivery Tk ${order.deliveryFee}` : order.deliveryDiscount ? 'free delivery' : null]
  return {
    bn: `${bn.filter(Boolean).join(' + ')} = মোট ${order.total} টাকা`,
    en: `${en.filter(Boolean).join(' + ')} = Tk ${order.total}`,
  }
}

/** The fees staff changed in this quote: "ডেলিভারী খরচ 80 → 120 টাকা". */
export function feeChanges(previous: PreviousBill, order: Pick<OrderRef, 'serviceFee' | 'deliveryFee'>): Text[] {
  return (['serviceFee', 'deliveryFee'] as const)
    .filter(field => previous[field] !== order[field])
    .map(field => ({
      bn: `${FEE_LABELS[field].bn} ${previous[field]} → ${order[field]} টাকা`,
      en: `${FEE_LABELS[field].en} Tk ${previous[field]} → Tk ${order[field]}`,
    }))
}

const STATUS_MESSAGES: Partial<Record<OrderStatus, Text>> = {
  BOOKED: { bn: 'আপনার অর্ডার বুক করা হয়েছে।', en: 'Your order has been booked.' },
  IN_PROGRESS: { bn: 'আপনার অর্ডারের কাজ চলছে।', en: 'Your order is on its way.' },
  COMPLETED: { bn: 'অর্ডার সম্পন্ন হয়েছে। ধন্যবাদ!', en: 'Your order is complete. Thank you!' },
  CANCELLED: { bn: 'আপনার অর্ডার বাতিল করা হয়েছে।', en: 'Your order has been cancelled.' },
}

const withNote = (text: Text, note: string | null): Text => (note ? { bn: `${text.bn} ${note}`, en: `${text.en} ${note}` } : text)

/**
 * To admins: a customer placed an order. Bazar, medicine and shifting orders still need staff to
 * price them. An এখনই order says so in the title, so it stands out.
 */
export function orderCreatedContent(order: OrderRef): NotificationContent {
  const code = orderCode(order.number)
  const service = orderServiceLabel(order)
  const amount: Text = isQuotedService(order.service) ? { bn: 'দাম দিতে হবে', en: 'needs pricing' } : { bn: `${order.total} টাকা`, en: `Tk ${order.total}` }
  const type = deliveryType(order)
  const parts = (lang: keyof Text) => [service[lang], type?.[lang], order.user.name, amount[lang]].filter(Boolean).join(' · ')
  return {
    type: 'ORDER_CREATED',
    title: order.deliveryAsap ? { bn: `নতুন অর্ডার ${code} (এখনই)`, en: `New order ${code} (ASAP)` } : { bn: `নতুন অর্ডার ${code}`, en: `New order ${code}` },
    body: { bn: parts('bn'), en: parts('en') },
    data: { orderId: order.id, orderCode: code },
  }
}

/** To admins: the customer cancelled their own order (before booking, or instead of confirming a price). */
export function customerCancelledContent(order: OrderRef, to: OrderStatus): NotificationContent {
  const code = orderCode(order.number)
  return {
    type: 'ORDER_STATUS',
    title: { bn: `অর্ডার ${code} বাতিল`, en: `Order ${code} cancelled` },
    body: { bn: `${order.user.name} অর্ডারটি বাতিল করেছেন।`, en: `${order.user.name} cancelled the order.` },
    data: { orderId: order.id, orderCode: code, status: to },
  }
}

/** To the customer: staff moved their order to a new status (with the staff member's note, if any). */
export function statusChangedContent(order: OrderRef, to: OrderStatus, note: string | null): NotificationContent {
  const code = orderCode(order.number)
  const label = ORDER_STATUS_LABELS[to]
  return {
    type: 'ORDER_STATUS',
    title: { bn: `অর্ডার ${code}: ${label.bn}`, en: `Order ${code}: ${label.en}` },
    body: withNote(STATUS_MESSAGES[to] ?? label, note),
    data: { orderId: order.id, orderCode: code, status: to },
  }
}

/** To admins: the customer accepted the staff's prices, so the order is booked (and can be bought and delivered). */
export function customerConfirmedContent(order: OrderRef, to: OrderStatus): NotificationContent {
  const code = orderCode(order.number)
  const day = order.scheduledDate.toISOString().slice(0, 10)
  // An এখনই order was given the time it was placed; it goes as soon as possible.
  const delivery: Text = order.deliveryAsap ? { bn: ASAP_LABEL.bn, en: ASAP_LABEL.en.toLowerCase() } : { bn: `${day}, ${order.scheduledTime}`, en: `${day}, ${order.scheduledTime}` }
  return {
    type: 'ORDER_STATUS',
    title: { bn: `অর্ডার ${code} কনফার্ম`, en: `Order ${code} confirmed` },
    body: {
      bn: `${order.user.name} দাম কনফার্ম করেছেন · মোট ${order.total} টাকা · ডেলিভারি ${delivery.bn}।`,
      en: `${order.user.name} confirmed the price · Tk ${order.total} · delivery ${delivery.en}.`,
    },
    data: { orderId: order.id, orderCode: code, status: to },
  }
}

/**
 * To the customer: staff priced their order (or sent a new price). The body has
 * the whole bill, the fees staff changed and the staff note, so the customer can decide from the
 * notification itself; they confirm or cancel on the order page.
 */
export function quotedContent(order: OrderRef, quote: { previous: PreviousBill; note: string | null; requote: boolean }): NotificationContent {
  const code = orderCode(order.number)
  const { previous, note, requote } = quote
  const breakdown = billBreakdown(order)
  const fees = feeChanges(previous, order)
  const totalChanged = requote && previous.total !== order.total
  return {
    type: 'ORDER_BILL',
    title: requote ? { bn: `অর্ডার ${code}: নতুন দাম`, en: `Order ${code}: new price` } : { bn: `অর্ডার ${code}: দাম জানানো হয়েছে`, en: `Order ${code}: price ready` },
    body: {
      bn: sentences(
        [totalChanged ? `মোট বিল ${previous.total} থেকে ${order.total} টাকা হয়েছে` : null, breakdown.bn, ...fees.map(fee => fee.bn), note, 'দেখে কনফার্ম বা বাতিল করুন'],
        '।',
      ),
      en: sentences(
        [totalChanged ? `Total changed from Tk ${previous.total} to Tk ${order.total}` : null, breakdown.en, ...fees.map(fee => fee.en), note, 'Please confirm or cancel'],
        '.',
      ),
    },
    data: { orderId: order.id, orderCode: code, status: 'QUOTED' },
  }
}

const WAITING_FOR: Record<ReferralJoinedEvent['qualifyOn'], Text> = {
  signup: { bn: '', en: '' },
  booked: { bn: 'প্রথম অর্ডার বুক হলেই গোনা হবে।', en: 'They count once their first order is booked.' },
  completed: { bn: 'প্রথম অর্ডার ডেলিভারি হলেই গোনা হবে।', en: 'They count once their first order is delivered.' },
}
const deliveriesText = (count: number): Text => ({ bn: `${count}টি ফ্রি ডেলিভারি`, en: `${count} free ${count === 1 ? 'delivery' : 'deliveries'}` })
const USE_IT: Text = { bn: 'পরের অর্ডারে নিজে থেকেই ব্যবহার হবে।', en: 'Your next order uses it by itself.' }

/** To the customer: a friend signed up with their code. */
export function referralJoinedContent({ friendName, qualifyOn }: ReferralJoinedEvent): NotificationContent {
  return {
    type: 'REFERRAL',
    title: { bn: `${friendName} আপনার কোডে যোগ দিয়েছেন`, en: `${friendName} joined with your code` },
    body: WAITING_FOR[qualifyOn],
    data: { referral: true },
  }
}

/** To the customer: a friend now counts, and perhaps completed a reward. */
export function referralQualifiedContent({ friendName, deliveries, progress }: ReferralQualifiedEvent): NotificationContent {
  const earned = deliveriesText(deliveries)
  return {
    type: 'REFERRAL',
    title: deliveries
      ? { bn: `অভিনন্দন! ${earned.bn} পেয়েছেন`, en: `Congratulations! You earned ${earned.en}` }
      : { bn: `রেফার ${progress.count}/${progress.needed}: ${friendName} গোনা হয়েছে`, en: `Referrals ${progress.count}/${progress.needed}: ${friendName} counts` },
    body: deliveries
      ? { bn: `${friendName} সহ আপনার বন্ধুরা যোগ দিয়েছেন। ${USE_IT.bn}`, en: `Thanks to ${friendName} and your other friends. ${USE_IT.en}` }
      : progress.open
        ? { bn: `আর ${progress.left} জন হলেই ফ্রি ডেলিভারি।`, en: `${progress.left} more to go for free delivery.` }
        : { bn: 'বন্ধুকে আনার জন্য ধন্যবাদ!', en: 'Thank you for bringing a friend!' },
    data: { referral: true },
  }
}

/** To the customer: free deliveries from staff, for joining with a friend's code, or from rules that became easier. */
export function freeDeliveryGrantedContent({ count, source }: FreeDeliveryGrantedEvent): NotificationContent {
  const given = deliveriesText(count)
  return {
    type: 'REFERRAL',
    title: source === 'WELCOME' ? { bn: `স্বাগতম! ${given.bn} উপহার`, en: `Welcome! ${given.en} for you` } : { bn: `${given.bn} পেয়েছেন`, en: `You have ${given.en}` },
    body: USE_IT,
    data: { referral: true },
  }
}

/** To every customer: staff announced one of আজকের অফার. */
export function offerContent(offer: { id: string; title: Text; body: Text | null }): NotificationContent {
  return {
    type: 'OFFER',
    title: { bn: `আজকের অফার: ${offer.title.bn}`, en: `Today's offer: ${offer.title.en}` },
    body: offer.body ?? { bn: 'আজকের অফার দেখুন।', en: "See today's offers." },
    data: { offerId: offer.id },
  }
}
