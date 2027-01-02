import { APP_NAME } from './brand'
import type { Lang, ServiceId } from './enums'
import { toLatinDigits } from './format'

// Refer & share (owner's request: "১০ জনকে রেফার বা শেয়ার করলে, ২ ডেলিভারি ফ্রি"). A customer shares their
// code or link; a friend who joins with it and gets a first order delivered counts as one referral,
// and every `referralsNeeded` of them earn `rewardDeliveries` free deliveries. Staff set every number
// (`ReferralProgram`, the Setting row `referral.program`). The app's port is mobile/lib/core/referral.dart,
// and both run referral.cases.json.

/** A customer's code: six of these, so nothing reads two ways (no 0/O, no 1/I). */
export const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const REFERRAL_CODE_LENGTH = 6
export const REFERRAL_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/

/**
 * What someone typed or pasted as a code, tidied: the code out of a pasted link (…/r/K7M2QP or
 * ?ref=K7M2QP), upper case, Bengali digits as Latin, without spaces or dashes.
 */
export function normalizeReferralCode(value: string): string {
  const fromLink = /(?:\/r\/|[?&]ref=)([^/?#&\s]+)/i.exec(value)
  return toLatinDigits(fromLink?.[1] ?? value)
    .replace(/[\s\-_.]/g, '')
    .toUpperCase()
}

export const isReferralCode = (value: string) => REFERRAL_CODE_PATTERN.test(value)

/** The link a customer shares. It opens the sign-up page with the code filled in (next.config.mjs). */
export const referralLink = (origin: string, code: string) => `${origin.replace(/\/+$/, '')}/r/${code}`

/** The services with a delivery charge a free delivery can waive (house shifting has none). */
export const FREE_DELIVERY_SERVICES = ['bazar', 'medicine', 'lpg', 'parcel'] as const satisfies readonly ServiceId[]
export type FreeDeliveryService = (typeof FREE_DELIVERY_SERVICES)[number]

/** When a friend counts: on joining, when their first order is booked, or when it is delivered. */
export const QUALIFY_EVENTS = ['signup', 'booked', 'completed'] as const
export type QualifyEvent = (typeof QUALIFY_EVENTS)[number]

/** A later event also counts a friend the rule asked less of (the rule was changed meanwhile). */
export const QUALIFY_RANK: Record<QualifyEvent, number> = { signup: 0, booked: 1, completed: 2 }

/** Whether something that just happened to a friend (`event`) makes them count under the rule `qualifyOn`. */
export const qualifiesOn = (event: QualifyEvent, qualifyOn: QualifyEvent) => QUALIFY_RANK[event] >= QUALIFY_RANK[qualifyOn]

export const REFERRAL_STATUSES = ['PENDING', 'QUALIFIED'] as const
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number]

/** Where a free delivery came from: a referral reward, the gift for joining with a code, or staff. */
export const FREE_DELIVERY_SOURCES = ['REFERRAL_REWARD', 'WELCOME', 'STAFF'] as const
export type FreeDeliverySource = (typeof FREE_DELIVERY_SOURCES)[number]

export const FREE_DELIVERY_STATES = ['available', 'used', 'expired'] as const
export type FreeDeliveryState = (typeof FREE_DELIVERY_STATES)[number]

/** The rules of refer & share. Staff change them on /admin/referrals; GET /catalog carries them. */
export interface ReferralProgram {
  /** Off: no new referrals and no invite screens. Free deliveries already earned still work. */
  enabled: boolean
  /** Friends who must count for one reward. */
  referralsNeeded: number
  /** Free deliveries one reward gives. */
  rewardDeliveries: number
  /** Every `referralsNeeded` friends earn again; off, only the first reward. */
  repeat: boolean
  qualifyOn: QualifyEvent
  /** Free deliveries the friend gets on joining with a code (0: none). */
  friendDeliveries: number
  /** The most taka one free delivery waives; null waives the whole delivery charge. */
  maxDiscount: number | null
  /** Days until an earned free delivery expires; null never. */
  expiryDays: number | null
  /** The services a free delivery may be used on. */
  services: FreeDeliveryService[]
}

/** The owner's rule: 10 friends, 2 free deliveries, counted when the friend's first order is delivered. */
export const DEFAULT_REFERRAL_PROGRAM: ReferralProgram = {
  enabled: true,
  referralsNeeded: 10,
  rewardDeliveries: 2,
  repeat: true,
  qualifyOn: 'completed',
  friendDeliveries: 0,
  maxDiscount: null,
  expiryDays: null,
  services: [...FREE_DELIVERY_SERVICES],
}

/**
 * What a free delivery takes off an order's delivery charge: all of it, or up to `maxDiscount`.
 * Nothing on a service that isn't in the program's list, or when there is no charge.
 */
export function freeDeliveryDiscount(fee: number, service: ServiceId, program: Pick<ReferralProgram, 'maxDiscount' | 'services'>): number {
  if (!(fee > 0) || !(program.services as readonly ServiceId[]).includes(service)) return 0
  return program.maxDiscount === null ? fee : Math.min(fee, Math.max(0, program.maxDiscount))
}

export interface ReferralProgress {
  /** Counted friends not yet rewarded, at most `needed`. */
  count: number
  needed: number
  left: number
  /** False once the only reward is earned (`repeat` off). */
  open: boolean
}

/** How far a customer is from the next reward: `unrewarded` counted friends, `rewards` earned so far. */
export function referralProgress(unrewarded: number, rewards: number, program: Pick<ReferralProgram, 'referralsNeeded' | 'repeat'>): ReferralProgress {
  const needed = Math.max(1, program.referralsNeeded)
  const open = program.repeat || rewards === 0
  const count = open ? Math.min(Math.max(0, unrewarded), needed) : needed
  return { count, needed, left: needed - count, open }
}

/** The friend's name as the one who invited them sees it: the first word only. */
export const referralFriendName = (name: string) => name.trim().split(/\s+/)[0]?.slice(0, 24) || '—'

/** The message a customer shares. The code is in the words too, for a friend who installs the app and types it. */
export function referralShareText(code: string, link: string, program: Pick<ReferralProgram, 'friendDeliveries'>, lang: Lang): string {
  const gift = program.friendDeliveries
  return lang === 'bn'
    ? `${APP_NAME.bn}-এ বাজার, ঔষুধ, গ্যাস, পার্সেল সব ঘরে বসে অর্ডার করুন। আমার রেফার কোড ${code} দিয়ে সাইন আপ করুন${gift > 0 ? `, পাবেন ${gift}টি ফ্রি ডেলিভারি` : ''}: ${link}`
    : `Order groceries, medicine, gas and parcels from home with ${APP_NAME.en}. Sign up with my referral code ${code}${gift > 0 ? ` and get ${gift} free ${gift === 1 ? 'delivery' : 'deliveries'}` : ''}: ${link}`
}
