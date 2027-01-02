import { randomInt } from 'node:crypto'

import { REFERRAL_ALPHABET, REFERRAL_CODE_LENGTH } from '@/shared'

import type { Prisma } from '../generated/prisma/client'

/** A random code, e.g. K7M2QP (about a billion of them). */
export const randomReferralCode = () => Array.from({ length: REFERRAL_CODE_LENGTH }, () => REFERRAL_ALPHABET[randomInt(REFERRAL_ALPHABET.length)]).join('')

/** A code no customer has yet, for a new customer's row (the column is unique). */
export async function newReferralCode(db: Pick<Prisma.TransactionClient, 'user'>): Promise<string> {
  for (;;) {
    const code = randomReferralCode()
    if (!(await db.user.findUnique({ where: { referralCode: code }, select: { id: true } }))) return code
  }
}
