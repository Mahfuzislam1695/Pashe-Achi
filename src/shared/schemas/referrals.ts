import { z } from 'zod'

import { FREE_DELIVERY_SERVICES, isReferralCode, normalizeReferralCode, QUALIFY_EVENTS, REFERRAL_STATUSES, type ReferralProgram } from '../referral'
import { cursorQuery, isoDay, optionalText, orderedRange, pageQuery, rangeError } from './common'

const codeText = z.string({ error: 'referral.invalid' }).trim().max(300, { error: 'referral.invalid' })

/** A friend's code, tidied (spaces, dashes, lower case, a pasted link). */
export const referralCode = codeText.transform(normalizeReferralCode).refine(isReferralCode, { error: 'referral.invalid' })

/** The sign-up form's optional code box: blank is no code. */
export const optionalReferralCode = codeText
  .transform(value => normalizeReferralCode(value) || undefined)
  .refine(value => value === undefined || isReferralCode(value), { error: 'referral.invalid' })
  .optional()

/** GET /referrals/check?code: whose code it is, for the sign-up form. */
export const checkReferralQuerySchema = z.object({ code: z.string().trim().max(300) })
export type CheckReferralQuery = z.infer<typeof checkReferralQuerySchema>

/** POST /referrals/claim: a friend's code, added after signing up. */
export const claimReferralSchema = z.object({ code: referralCode })
export type ClaimReferralInput = z.infer<typeof claimReferralSchema>

export const listReferralFriendsQuerySchema = z.object(cursorQuery)
export type ListReferralFriendsQuery = z.infer<typeof listReferralFriendsQuerySchema>

const whole = (min: number, max: number) => z.number({ error: 'field.invalid' }).int({ error: 'field.invalid' }).min(min, { error: 'field.invalid' }).max(max, { error: 'field.invalid' })
const flag = z.boolean({ error: 'field.invalid' })

/** The most free deliveries one reward, one joining gift or one gift from staff can give. */
export const MAX_FREE_DELIVERIES = 20

/** PUT /admin/referrals/settings: the whole program. */
export const referralProgramSchema = z.object({
  enabled: flag,
  referralsNeeded: whole(1, 100),
  rewardDeliveries: whole(1, MAX_FREE_DELIVERIES),
  repeat: flag,
  qualifyOn: z.enum(QUALIFY_EVENTS, { error: 'field.invalid' }),
  friendDeliveries: whole(0, MAX_FREE_DELIVERIES),
  maxDiscount: whole(1, 100_000).nullable(),
  expiryDays: whole(1, 3650).nullable(),
  services: z
    .array(z.enum(FREE_DELIVERY_SERVICES, { error: 'field.invalid' }), { error: 'field.invalid' })
    .min(1, { error: 'referral.services' })
    .max(20, { error: 'field.invalid' })
    .transform(list => FREE_DELIVERY_SERVICES.filter(service => list.includes(service))),
}) satisfies z.ZodType<ReferralProgram>
export type ReferralProgramInput = z.infer<typeof referralProgramSchema>

/** POST /admin/customers/:id/free-deliveries: staff give a customer free deliveries. */
export const grantFreeDeliverySchema = z.object({
  count: whole(1, MAX_FREE_DELIVERIES),
  /** Why; kept with the free delivery and in the history log, never shown to the customer. */
  note: optionalText(200),
})
export type GrantFreeDeliveryInput = z.infer<typeof grantFreeDeliverySchema>

const referralFilters = {
  /** Either person's name or mobile, or a referral code. */
  q: z.string().trim().max(80).optional(),
  /** Only the friends this customer brought. */
  referrerId: z.string().max(64).optional(),
  /** Joined on these days (YYYY-MM-DD, inclusive, Bangladesh time). */
  from: isoDay.optional(),
  to: isoDay.optional(),
}

/** GET /admin/referrals, newest first. */
export const listReferralsQuerySchema = z
  .object({ ...pageQuery, ...referralFilters, status: z.enum(REFERRAL_STATUSES).optional() })
  .refine(orderedRange, rangeError)
export type ListReferralsQuery = z.infer<typeof listReferralsQuerySchema>

/** GET /admin/referrals/stats (the status aside, so every tab gets its count). */
export const referralStatsQuerySchema = z.object(referralFilters).refine(orderedRange, rangeError)
export type ReferralStatsQuery = z.infer<typeof referralStatsQuerySchema>
