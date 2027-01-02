import { Injectable } from '@nestjs/common'
import type { AuthResponse, CustomerDto, LoginInput, SignupInput } from '@/shared'

import { type ClientInfo, customerActor } from '../audit/actor'
import { AuditService } from '../audit/audit.service'
import { CatalogService } from '../catalog/catalog.service'
import { AppException } from '../common/app.exception'
import { PrismaService } from '../prisma/prisma.service'
import { newReferralCode } from '../referrals/referral-code'
import { type ReferralNews, ReferralsService } from '../referrals/referrals.service'
import { locationColumns, toCustomerDto } from '../users/user.mapper'
import { DUMMY_HASH, hashPassword, verifyPassword } from './password'
import { TokenService } from './token.service'

@Injectable()
export class CustomerAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly catalog: CatalogService,
    private readonly referrals: ReferralsService,
  ) {}

  async signup(input: SignupInput, client: ClientInfo = {}): Promise<AuthResponse<CustomerDto>> {
    const existing = await this.prisma.user.findUnique({ where: { mobile: input.mobile }, select: { id: true } })
    if (existing) throw AppException.conflict('mobile.taken')

    // While the super admin's switch is off the mobile number is the password, so the account still
    // has one when the switch is turned on.
    const { password: passwordOn } = await this.catalog.getCustomerAuth()
    if (passwordOn && !input.password) throw AppException.badRequest('password.required')
    const passwordHash = await hashPassword(passwordOn ? input.password! : input.mobile)
    const { user, news } = await this.prisma.$transaction(async tx => {
      const created = await tx.user.create({
        data: { name: input.name, mobile: input.mobile, ...locationColumns(input.location), lang: input.lang ?? 'bn', passwordHash, referralCode: await newReferralCode(tx) },
      })
      const actor = customerActor(created, client)
      await this.audit.record({
        action: 'CUSTOMER_SIGNED_UP',
        actor,
        entity: { type: 'CUSTOMER', id: created.id, label: created.name },
      }, tx)
      // A wrong code undoes the sign-up, so the form can show it and the customer try again.
      const news: ReferralNews[] = input.referralCode ? await this.referrals.join(tx, created, input.referralCode, actor) : []
      return { user: created, news }
    })
    this.referrals.announce(news)
    const { refreshId: _, ...tokens } = await this.tokens.issue('customer', user.id, { userAgent: client.userAgent })
    return { user: toCustomerDto(user), tokens }
  }

  /** With the super admin's switch off, the mobile number alone logs in (every account; passwords are kept). */
  async login(input: LoginInput, userAgent?: string): Promise<AuthResponse<CustomerDto>> {
    const { password: passwordOn } = await this.catalog.getCustomerAuth()
    const user = await this.prisma.user.findUnique({ where: { mobile: input.mobile } })
    if (passwordOn) {
      if (!input.password) throw AppException.badRequest('password.required')
      const valid = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH)
      if (!user || !valid) throw AppException.unauthorized('auth.invalid')
    } else if (!user) {
      throw AppException.unauthorized('auth.no_account')
    }
    if (user.isBlocked) throw AppException.forbidden('auth.blocked')

    const { refreshId: _, ...tokens } = await this.tokens.issue('customer', user.id, { userAgent })
    return { user: toCustomerDto(user), tokens }
  }

  async refresh(refreshToken: string | undefined, userAgent?: string): Promise<AuthResponse<CustomerDto>> {
    const { ownerId, tokens } = await this.tokens.rotate('customer', refreshToken, userAgent)
    const user = await this.prisma.user.findUnique({ where: { id: ownerId } })
    if (!user) throw AppException.unauthorized()
    if (user.isBlocked) {
      await this.tokens.revokeAll('customer', user.id)
      throw AppException.forbidden('auth.blocked')
    }
    return { user: toCustomerDto(user), tokens }
  }

  logout(refreshToken: string | undefined) {
    return this.tokens.revoke(refreshToken)
  }
}
