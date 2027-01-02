import { describe, expect, it } from 'vitest'

import type { ServiceId } from './enums'
import {
  DEFAULT_REFERRAL_PROGRAM,
  type FreeDeliveryService,
  freeDeliveryDiscount,
  isReferralCode,
  normalizeReferralCode,
  type QualifyEvent,
  qualifiesOn,
  REFERRAL_ALPHABET,
  referralFriendName,
  referralLink,
  referralProgress,
  referralShareText,
} from './referral'
import cases from './referral.cases.json'
import { claimReferralSchema, grantFreeDeliverySchema, referralProgramSchema } from './schemas/referrals'
import { signupSchema } from './schemas/auth'

describe('refer & share', () => {
  it('has an alphabet of 32 letters and digits, none of them read two ways', () => {
    expect(REFERRAL_ALPHABET).toHaveLength(32)
    expect(new Set(REFERRAL_ALPHABET).size).toBe(32)
    expect(REFERRAL_ALPHABET).not.toMatch(/[01IO]/)
    expect(isReferralCode(REFERRAL_ALPHABET.slice(0, 6))).toBe(true)
  })

  it.each(cases.normalize)('reads "$input" as the code "$code"', ({ input, code, valid }) => {
    expect(normalizeReferralCode(input)).toBe(code)
    expect(isReferralCode(normalizeReferralCode(input))).toBe(valid)
  })

  it.each(cases.discount)('waives $discount of a $fee delivery charge on $service', ({ fee, service, maxDiscount, services, discount }) => {
    expect(freeDeliveryDiscount(fee, service as ServiceId, { maxDiscount, services: services as FreeDeliveryService[] })).toBe(discount)
  })

  it.each(cases.progress)('counts $unrewarded of $needed after $rewards rewards', ({ unrewarded, rewards, needed, repeat, count, left, open }) => {
    expect(referralProgress(unrewarded, rewards, { referralsNeeded: needed, repeat })).toEqual({ count, needed, left, open })
  })

  it.each(cases.qualifies)('$event under the rule $rule', ({ event, rule, counts }) => {
    expect(qualifiesOn(event as QualifyEvent, rule as QualifyEvent)).toBe(counts)
  })

  it.each(cases.friendName)('shows "$name" as "$first"', ({ name, first }) => {
    expect(referralFriendName(name)).toBe(first)
  })

  it('makes the link and the words to share, with the code in both', () => {
    const link = referralLink('https://kingfisherbd24.com/', 'K7M2QP')
    expect(link).toBe('https://kingfisherbd24.com/r/K7M2QP')
    expect(normalizeReferralCode(link)).toBe('K7M2QP')
    for (const lang of ['bn', 'en'] as const) {
      const text = referralShareText('K7M2QP', link, DEFAULT_REFERRAL_PROGRAM, lang)
      expect(text).toContain('K7M2QP')
      expect(text).toContain(link)
    }
    expect(referralShareText('K7M2QP', link, { friendDeliveries: 1 }, 'en')).toContain('1 free delivery')
    expect(referralShareText('K7M2QP', link, { friendDeliveries: 2 }, 'bn')).toContain('2টি ফ্রি ডেলিভারি')
  })

  it('takes the program as staff save it, and refuses numbers out of range', () => {
    expect(referralProgramSchema.parse(DEFAULT_REFERRAL_PROGRAM)).toEqual(DEFAULT_REFERRAL_PROGRAM)
    // Services come back once each, in the usual order.
    expect(referralProgramSchema.parse({ ...DEFAULT_REFERRAL_PROGRAM, services: ['parcel', 'bazar', 'parcel'] }).services).toEqual(['bazar', 'parcel'])
    for (const bad of [{ referralsNeeded: 0 }, { rewardDeliveries: 0 }, { friendDeliveries: -1 }, { maxDiscount: 0 }, { expiryDays: 0 }, { services: [] }, { services: ['shifting'] }, { qualifyOn: 'paid' }]) {
      expect(referralProgramSchema.safeParse({ ...DEFAULT_REFERRAL_PROGRAM, ...bad }).success).toBe(false)
    }
  })

  it('tidies a code on sign-up and on a claim, and takes a sign-up without one', () => {
    const signup = { name: 'রহিম', mobile: '01711111111', location: { address: 'মিরপুর ১০' } }
    expect(signupSchema.parse({ ...signup, referralCode: ' k7m-2qp ' }).referralCode).toBe('K7M2QP')
    expect(signupSchema.parse(signup).referralCode).toBeUndefined()
    expect(signupSchema.parse({ ...signup, referralCode: '  ' }).referralCode).toBeUndefined()
    expect(signupSchema.safeParse({ ...signup, referralCode: 'nope' }).error?.issues[0]?.message).toBe('referral.invalid')
    expect(claimReferralSchema.parse({ code: 'https://kingfisherbd24.com/r/k7m2qp' }).code).toBe('K7M2QP')
    expect(claimReferralSchema.safeParse({ code: '' }).success).toBe(false)
  })

  it('lets staff give 1 to 20 free deliveries', () => {
    expect(grantFreeDeliverySchema.parse({ count: 2 })).toEqual({ count: 2 })
    expect(grantFreeDeliverySchema.safeParse({ count: 0 }).success).toBe(false)
    expect(grantFreeDeliverySchema.safeParse({ count: 21 }).success).toBe(false)
  })
})
