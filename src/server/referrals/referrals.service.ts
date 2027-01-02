import { Injectable } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import {
  type AdminReferralDto,
  type CustomerReferralDto,
  type FreeDeliveryDto,
  freeDeliveryDiscount,
  type GrantFreeDeliveryInput,
  isReferralCode,
  type ListReferralFriendsQuery,
  type ListReferralsQuery,
  normalizeReferralCode,
  orderCode,
  type PagedList,
  type Paginated,
  type QualifyEvent,
  qualifiesOn,
  type ReferralCheckDto,
  type ReferralFriendDto,
  referralFriendName,
  type ReferralPersonDto,
  type ReferralProgram,
  type ReferralProgramInput,
  referralProgress,
  type ReferralStatsDto,
  type ReferralStatsQuery,
  type ReferralSummaryDto,
  type ServiceId,
} from '@/shared'

import { type AuditActor, SYSTEM_ACTOR } from '../audit/actor'
import { AuditService } from '../audit/audit.service'
import { diffChanges } from '../audit/diff'
import { CatalogService, REFERRAL_PROGRAM_KEY } from '../catalog/catalog.service'
import { AppException } from '../common/app.exception'
import { DOMAIN_EVENTS, type FreeDeliveryGrantedEvent, type ReferralJoinedEvent, type ReferralQualifiedEvent } from '../common/domain-events'
import { bdDayRange, offsetArgs, pageArgs, toPage, toPaged } from '../common/pagination'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

type Tx = Prisma.TransactionClient

const DAY_MS = 24 * 60 * 60 * 1000
const FREE_DELIVERIES_SHOWN = 50

const person = { select: { id: true, name: true, mobile: true, deletedAt: true } } as const
type PersonRow = { id: string; name: string; mobile: string; deletedAt: Date | null }

/** A deleted account's mobile is only a placeholder ("deleted-<id>"). */
const toPerson = (row: PersonRow): ReferralPersonDto => ({ id: row.id, name: row.name, mobile: row.deletedAt ? '' : row.mobile, deleted: row.deletedAt !== null })

const referralInclude = { referrer: person, referee: person, qualifyingOrder: { select: { id: true, number: true } } } satisfies Prisma.ReferralInclude

const toAdminReferral = (row: Prisma.ReferralGetPayload<{ include: typeof referralInclude }>): AdminReferralDto => ({
  id: row.id,
  status: row.status,
  code: row.code,
  referrer: toPerson(row.referrer),
  referee: toPerson(row.referee),
  order: row.qualifyingOrder ? { id: row.qualifyingOrder.id, code: orderCode(row.qualifyingOrder.number) } : null,
  rewarded: row.rewardId !== null,
  createdAt: row.createdAt.toISOString(),
  qualifiedAt: row.qualifiedAt?.toISOString() ?? null,
})

const freeDeliveryInclude = { admin: { select: { name: true } }, order: { select: { id: true, number: true, deliveryDiscount: true } } } satisfies Prisma.FreeDeliveryInclude

const toFreeDelivery = (row: Prisma.FreeDeliveryGetPayload<{ include: typeof freeDeliveryInclude }>, now: Date): FreeDeliveryDto => ({
  id: row.id,
  source: row.source,
  state: row.orderId ? 'used' : row.expiresAt && row.expiresAt <= now ? 'expired' : 'available',
  note: row.note,
  grantedBy: row.admin?.name ?? null,
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt?.toISOString() ?? null,
  usedAt: row.usedAt?.toISOString() ?? null,
  order: row.order ? { id: row.order.id, code: orderCode(row.order.number), discount: row.order.deliveryDiscount } : null,
})

/** Free deliveries the customer can still use: not on an order, and not past their date. */
const usable = (now: Date): Prisma.FreeDeliveryWhereInput => ({ orderId: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] })

const expiry = (program: ReferralProgram, now: Date) => (program.expiryDays ? new Date(now.getTime() + program.expiryDays * DAY_MS) : null)

/** The program as the history log compares it (the services as one line of text). */
const PROGRAM_FIELDS = ['enabled', 'referralsNeeded', 'rewardDeliveries', 'repeat', 'qualifyOn', 'friendDeliveries', 'maxDiscount', 'expiryDays', 'freeDeliveryServices'] as const
const programForAudit = ({ services, ...rest }: ReferralProgram) => ({ ...rest, freeDeliveryServices: services.join(', ') })

/** What joining or counting a friend leads to, announced once the transaction has committed. */
export type ReferralNews = { event: 'referralJoined'; payload: ReferralJoinedEvent } | { event: 'referralQualified'; payload: ReferralQualifiedEvent } | { event: 'freeDeliveryGranted'; payload: FreeDeliveryGrantedEvent }

/**
 * Refer & share (owner's request: "১০ জনকে রেফার বা শেয়ার করলে, ২ ডেলিভারি ফ্রি"). A friend who joins with a
 * customer's code is a Referral; it counts when the friend reaches what the program asks (usually a
 * first order delivered), every `referralsNeeded` counted friends make a reward of `rewardDeliveries`
 * free deliveries, and an order with a delivery charge uses one up. Every rule is the staff's
 * (`ReferralProgram`). The methods that take `tx` run inside the caller's transaction (a sign-up, an
 * order, a status change) and return the news to `announce` after it commits.
 */
@Injectable()
export class ReferralsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  announce(news: readonly ReferralNews[]) {
    for (const { event, payload } of news) this.events.emit(DOMAIN_EVENTS[event], payload)
  }

  // Joining with a code

  /** Whose code it is, for the sign-up form. An unknown code, or any while the program is off, is not valid. */
  async check(rawCode: string): Promise<ReferralCheckDto> {
    const code = normalizeReferralCode(rawCode)
    const program = await this.catalog.getReferralProgram()
    const owner = program.enabled && isReferralCode(code) ? await this.findReferrer(this.prisma, code) : null
    return { valid: !!owner, name: owner ? referralFriendName(owner.name) : null }
  }

  private findReferrer(db: Pick<Tx, 'user'>, code: string) {
    return db.user.findFirst({ where: { referralCode: code, deletedAt: null, isBlocked: false }, select: { id: true, name: true, referredBy: { select: { referrerId: true } } } })
  }

  /**
   * Ties a new customer to the friend whose code they used, and gives them the joining gift, if any. A
   * code nobody has is referral.invalid. While the program is off the code is ignored.
   */
  async join(tx: Tx, friend: { id: string; name: string }, code: string, actor: AuditActor): Promise<ReferralNews[]> {
    const program = await this.catalog.getReferralProgram(tx)
    if (!program.enabled) return []
    const referrer = await this.findReferrer(tx, code)
    if (!referrer) throw AppException.badRequest('referral.invalid')
    // Their own code, or that of someone they brought themselves (the two would count for each other).
    if (referrer.id === friend.id || referrer.referredBy?.referrerId === friend.id) throw AppException.badRequest('referral.own')

    const referral = await tx.referral.create({ data: { referrerId: referrer.id, refereeId: friend.id, code } })
    await this.audit.record({ action: 'REFERRAL_JOINED', actor, entity: { type: 'REFERRAL', id: referrer.id, label: referrer.name }, meta: { code, friend: friend.name } }, tx)

    const news: ReferralNews[] = []
    if (program.friendDeliveries > 0) {
      const now = new Date()
      await tx.freeDelivery.createMany({
        data: Array.from({ length: program.friendDeliveries }, () => ({ userId: friend.id, source: 'WELCOME' as const, referralId: referral.id, expiresAt: expiry(program, now) })),
      })
      news.push({ event: 'freeDeliveryGranted', payload: { userId: friend.id, count: program.friendDeliveries, source: 'WELCOME' } })
    }
    // Under the "sign-up" rule they count at once, and that says it all; otherwise tell the friend's inviter they joined.
    const counted = qualifiesOn('signup', program.qualifyOn) ? await this.count(tx, { ...referral, refereeName: friend.name }, null, program) : []
    return [...news, ...(counted.length ? counted : [{ event: 'referralJoined' as const, payload: { referrerId: referrer.id, friendName: referralFriendName(friend.name), qualifyOn: program.qualifyOn } }])]
  }

  /** A friend's code added after signing up: once, and only before the first order. */
  async claim(userId: string, code: string, actor: AuditActor): Promise<ReferralSummaryDto> {
    const news = await this.prisma.$transaction(async tx => {
      // One claim at a time, and no order slipping in between (an order's foreign key waits for this lock).
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true, referredBy: { select: { id: true } }, _count: { select: { orders: true } } } })
      if (user.referredBy || user._count.orders > 0) throw AppException.conflict('referral.already')
      if (!(await this.catalog.getReferralProgram(tx)).enabled) throw AppException.conflict('referral.closed')
      return this.join(tx, user, code, actor)
    })
    this.announce(news)
    return this.summary(userId)
  }

  // Counting friends and giving rewards

  /**
   * A customer's order was booked or completed: if a friend brought them and they don't count yet, and
   * that is what the program asks, they count now, and the friend may earn a reward.
   */
  async qualify(tx: Tx, order: { id: string; userId: string }, event: QualifyEvent): Promise<ReferralNews[]> {
    const referral = await tx.referral.findUnique({ where: { refereeId: order.userId }, select: { id: true, referrerId: true, status: true, referee: { select: { name: true } } } })
    if (referral?.status !== 'PENDING') return []
    const program = await this.catalog.getReferralProgram(tx)
    if (!program.enabled || !qualifiesOn(event, program.qualifyOn)) return []
    return this.count(tx, { ...referral, refereeName: referral.referee.name }, order.id, program)
  }

  private async count(tx: Tx, referral: { id: string; referrerId: string; refereeName: string }, orderId: string | null, program: ReferralProgram): Promise<ReferralNews[]> {
    const referrer = await this.lockReferrer(tx, referral.referrerId)
    const { count } = await tx.referral.updateMany({ where: { id: referral.id, status: 'PENDING' }, data: { status: 'QUALIFIED', qualifiedAt: new Date(), qualifyingOrderId: orderId } })
    if (count !== 1) return []
    const friendName = referralFriendName(referral.refereeName)
    await this.audit.record({ action: 'REFERRAL_QUALIFIED', actor: SYSTEM_ACTOR, entity: { type: 'REFERRAL', id: referrer.id, label: referrer.name }, meta: { friend: referral.refereeName } }, tx)
    const { deliveries, progress } = await this.reward(tx, referrer, program)
    return [{ event: 'referralQualified', payload: { referrerId: referrer.id, friendName, deliveries, progress } }]
  }

  /** Holds the referrer until commit, so two friends counting at once can't both (or neither) complete a reward. */
  private async lockReferrer(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR NO KEY UPDATE`
    return tx.user.findUniqueOrThrow({ where: { id }, select: { id: true, name: true } })
  }

  /** Turns every full set of counted, unrewarded friends into a reward. The referrer's row must be locked. */
  private async reward(tx: Tx, referrer: { id: string; name: string }, program: ReferralProgram) {
    const friends = await tx.referral.findMany({ where: { referrerId: referrer.id, status: 'QUALIFIED', rewardId: null }, orderBy: [{ qualifiedAt: 'asc' }, { id: 'asc' }], select: { id: true } })
    const waiting = friends.map(friend => friend.id)
    let rewards = await tx.referralReward.count({ where: { userId: referrer.id } })
    let deliveries = 0
    while (waiting.length >= program.referralsNeeded && (program.repeat || rewards === 0)) {
      const now = new Date()
      const reward = await tx.referralReward.create({ data: { userId: referrer.id, referrals: program.referralsNeeded, deliveries: program.rewardDeliveries } })
      await tx.referral.updateMany({ where: { id: { in: waiting.splice(0, program.referralsNeeded) } }, data: { rewardId: reward.id } })
      await tx.freeDelivery.createMany({
        data: Array.from({ length: program.rewardDeliveries }, () => ({ userId: referrer.id, source: 'REFERRAL_REWARD' as const, rewardId: reward.id, expiresAt: expiry(program, now) })),
      })
      await this.audit.record({
        action: 'REFERRAL_REWARDED',
        actor: SYSTEM_ACTOR,
        entity: { type: 'REFERRAL', id: referrer.id, label: referrer.name },
        changes: [{ field: 'freeDeliveries', from: null, to: program.rewardDeliveries }],
        meta: { referrals: program.referralsNeeded },
      }, tx)
      rewards += 1
      deliveries += program.rewardDeliveries
    }
    return { deliveries, progress: referralProgress(waiting.length, rewards, program) }
  }

  // Free deliveries on orders

  /**
   * Takes the customer's free delivery that expires first for an order with this delivery charge, and
   * says what it waives; null without one, or when it would waive nothing. The row stays locked until
   * the order commits (`use` ties it to the order), and another order placed meanwhile skips it.
   */
  async reserve(tx: Tx, userId: string, service: ServiceId, fee: number): Promise<{ id: string; discount: number } | null> {
    if (fee <= 0) return null
    const [free] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "FreeDelivery"
      WHERE "userId" = ${userId} AND "orderId" IS NULL AND ("expiresAt" IS NULL OR "expiresAt" > (now() AT TIME ZONE 'UTC'))
      ORDER BY "expiresAt" ASC NULLS LAST, "createdAt", "id"
      LIMIT 1 FOR UPDATE SKIP LOCKED`
    if (!free) return null
    const discount = freeDeliveryDiscount(fee, service, await this.catalog.getReferralProgram(tx))
    return discount > 0 ? { id: free.id, discount } : null
  }

  async use(tx: Tx, id: string, orderId: string) {
    await tx.freeDelivery.update({ where: { id }, data: { orderId, usedAt: new Date() } })
  }

  /** Gives an order's free delivery, if it holds one, back to the customer. */
  async giveBack(tx: Tx, orderId: string) {
    await tx.freeDelivery.updateMany({ where: { orderId }, data: { orderId: null, usedAt: null } })
  }

  // Customer

  async summary(userId: string): Promise<ReferralSummaryDto> {
    const now = new Date()
    const program = await this.catalog.getReferralProgram()
    const [user, byStatus, unrewarded, rewards, available, used] = await this.prisma.$transaction([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { referralCode: true, referredBy: { select: { referrer: { select: { name: true, deletedAt: true } } } }, _count: { select: { orders: true } } },
      }),
      this.prisma.referral.groupBy({ by: ['status'], where: { referrerId: userId }, _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.referral.count({ where: { referrerId: userId, status: 'QUALIFIED', rewardId: null } }),
      this.prisma.referralReward.count({ where: { userId } }),
      this.prisma.freeDelivery.aggregate({ where: { userId, ...usable(now) }, _count: { _all: true }, _min: { expiresAt: true } }),
      this.prisma.freeDelivery.count({ where: { userId, orderId: { not: null } } }),
    ])
    const counts = statusCounts(byStatus)
    const inviter = user.referredBy?.referrer
    return {
      code: user.referralCode,
      program,
      pending: counts.PENDING,
      qualified: counts.QUALIFIED,
      rewards,
      progress: referralProgress(unrewarded, rewards, program),
      freeDeliveries: { available: available._count._all, used, nextExpiresAt: available._min.expiresAt?.toISOString() ?? null },
      referredBy: inviter ? (inviter.deletedAt ? '—' : referralFriendName(inviter.name)) : null,
      canClaim: program.enabled && !user.referredBy && user._count.orders === 0,
    }
  }

  async friends(userId: string, query: ListReferralFriendsQuery): Promise<Paginated<ReferralFriendDto>> {
    const rows = await this.prisma.referral.findMany({
      where: { referrerId: userId },
      select: { id: true, status: true, createdAt: true, qualifiedAt: true, referee: { select: { name: true, deletedAt: true } } },
      ...pageArgs(query.cursor, query.limit),
    })
    return toPage(rows, query.limit, row => ({
      id: row.id,
      name: row.referee.deletedAt ? '—' : referralFriendName(row.referee.name),
      status: row.status,
      joinedAt: row.createdAt.toISOString(),
      qualifiedAt: row.qualifiedAt?.toISOString() ?? null,
    }))
  }

  // Staff

  async list(query: ListReferralsQuery): Promise<PagedList<AdminReferralDto>> {
    const where: Prisma.ReferralWhereInput = { ...this.adminWhere(query), ...(query.status ? { status: query.status } : {}) }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.referral.findMany({ where, include: referralInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...offsetArgs(query.page, query.limit) }),
      this.prisma.referral.count({ where }),
    ])
    return toPaged(rows, total, query, toAdminReferral)
  }

  async stats(query: ReferralStatsQuery): Promise<ReferralStatsDto> {
    const now = new Date()
    const [byStatus, rewards, available, used, unused, waived, top] = await this.prisma.$transaction([
      this.prisma.referral.groupBy({ by: ['status'], where: this.adminWhere(query), _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.referralReward.count(),
      this.prisma.freeDelivery.count({ where: usable(now) }),
      this.prisma.freeDelivery.count({ where: { orderId: { not: null } } }),
      this.prisma.freeDelivery.count({ where: { orderId: null } }),
      this.prisma.order.aggregate({ where: { freeDelivery: { isNot: null } }, _sum: { deliveryDiscount: true } }),
      this.prisma.referral.groupBy({ by: ['referrerId'], where: { status: 'QUALIFIED' }, _count: { _all: true }, orderBy: [{ _count: { referrerId: 'desc' } }, { referrerId: 'asc' }], take: 5 }),
    ])
    const people = await this.prisma.user.findMany({ where: { id: { in: top.map(row => row.referrerId) } }, ...person })
    const counts = statusCounts(byStatus)
    return {
      total: counts.PENDING + counts.QUALIFIED,
      byStatus: counts,
      rewards,
      freeDeliveries: { available, used, expired: unused - available },
      waived: waived._sum.deliveryDiscount ?? 0,
      topReferrers: top.flatMap(row => {
        const referrer = people.find(candidate => candidate.id === row.referrerId)
        return referrer ? [{ ...toPerson(referrer), qualified: countAll(row) }] : []
      }),
    }
  }

  /** Saves the rules, then rewards whoever already has enough friends under them (a smaller `referralsNeeded`). */
  async updateProgram(input: ReferralProgramInput, actor: AuditActor): Promise<ReferralProgram> {
    await this.prisma.$transaction(async tx => {
      const before = await this.catalog.getReferralProgram(tx)
      const value = JSON.stringify(input)
      await tx.setting.upsert({ where: { key: REFERRAL_PROGRAM_KEY }, create: { key: REFERRAL_PROGRAM_KEY, value }, update: { value } })
      const changes = diffChanges(programForAudit(before), programForAudit(input), PROGRAM_FIELDS)
      if (changes.length) await this.audit.record({ action: 'REFERRAL_SETTINGS_UPDATED', actor, entity: { type: 'REFERRAL' }, changes }, tx)
    })
    if (input.enabled) await this.settleAll(input)
    return input
  }

  private async settleAll(program: ReferralProgram) {
    const ready = await this.prisma.referral.groupBy({
      by: ['referrerId'],
      where: { status: 'QUALIFIED', rewardId: null },
      having: { referrerId: { _count: { gte: program.referralsNeeded } } },
    })
    // One transaction each: a long list never holds everyone's rows at once.
    for (const { referrerId } of ready) {
      const deliveries = await this.prisma.$transaction(async tx => (await this.reward(tx, await this.lockReferrer(tx, referrerId), program)).deliveries)
      if (deliveries) this.announce([{ event: 'freeDeliveryGranted', payload: { userId: referrerId, count: deliveries, source: 'REFERRAL_REWARD' } }])
    }
  }

  async forCustomer(userId: string): Promise<CustomerReferralDto> {
    const now = new Date()
    const program = await this.catalog.getReferralProgram()
    const [user, byStatus, unrewarded, rewards, available, freeDeliveries] = await this.prisma.$transaction([
      this.prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true, referredBy: { select: { status: true, referrer: person } } } }),
      this.prisma.referral.groupBy({ by: ['status'], where: { referrerId: userId }, _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.referral.count({ where: { referrerId: userId, status: 'QUALIFIED', rewardId: null } }),
      this.prisma.referralReward.count({ where: { userId } }),
      this.prisma.freeDelivery.count({ where: { userId, ...usable(now) } }),
      this.prisma.freeDelivery.findMany({ where: { userId }, include: freeDeliveryInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: FREE_DELIVERIES_SHOWN }),
    ])
    if (!user) throw AppException.notFound()
    const counts = statusCounts(byStatus)
    return {
      code: user.referralCode,
      referredBy: user.referredBy ? { ...toPerson(user.referredBy.referrer), status: user.referredBy.status } : null,
      pending: counts.PENDING,
      qualified: counts.QUALIFIED,
      rewards,
      progress: referralProgress(unrewarded, rewards, program),
      available,
      freeDeliveries: freeDeliveries.map(row => toFreeDelivery(row, now)),
    }
  }

  async grant(userId: string, input: GrantFreeDeliveryInput, actor: AuditActor): Promise<CustomerReferralDto> {
    await this.prisma.$transaction(async tx => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, deletedAt: true } })
      if (!user || user.deletedAt) throw AppException.notFound()
      const now = new Date()
      const note = input.note || null
      const expiresAt = expiry(await this.catalog.getReferralProgram(tx), now)
      await tx.freeDelivery.createMany({ data: Array.from({ length: input.count }, () => ({ userId, source: 'STAFF' as const, adminId: actor.id, note, expiresAt })) })
      await this.audit.record({
        action: 'FREE_DELIVERY_GRANTED',
        actor,
        entity: { type: 'REFERRAL', id: userId, label: user.name },
        changes: [{ field: 'freeDeliveries', from: null, to: input.count }],
        note,
      }, tx)
    })
    this.announce([{ event: 'freeDeliveryGranted', payload: { userId, count: input.count, source: 'STAFF' } }])
    return this.forCustomer(userId)
  }

  /** Takes back an unused free delivery; one on an order is free_delivery.used. */
  async revoke(id: string, actor: AuditActor): Promise<void> {
    await this.prisma.$transaction(async tx => {
      const free = await tx.freeDelivery.findUnique({ where: { id }, select: { user: { select: { id: true, name: true } } } })
      if (!free) throw AppException.notFound()
      const { count } = await tx.freeDelivery.deleteMany({ where: { id, orderId: null } })
      if (count !== 1) throw AppException.conflict('free_delivery.used')
      await this.audit.record({
        action: 'FREE_DELIVERY_REVOKED',
        actor,
        entity: { type: 'REFERRAL', id: free.user.id, label: free.user.name },
        changes: [{ field: 'freeDeliveries', from: 1, to: null }],
      }, tx)
    })
  }

  private adminWhere(query: ReferralStatsQuery): Prisma.ReferralWhereInput {
    const createdAt = bdDayRange(query.from, query.to)
    const code = query.q ? normalizeReferralCode(query.q) : ''
    return {
      ...(query.referrerId ? { referrerId: query.referrerId } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.q
        ? {
            OR: [
              ...(isReferralCode(code) ? [{ code }] : []),
              ...(['referrer', 'referee'] as const).flatMap(side => [{ [side]: { name: { contains: query.q, mode: 'insensitive' as const } } }, { [side]: { mobile: { contains: query.q } } }]),
            ],
          }
        : {}),
    }
  }
}

type StatusGroup = { status: 'PENDING' | 'QUALIFIED'; _count?: true | { _all?: number } }
const countAll = (row: { _count?: true | { _all?: number } }) => (typeof row._count === 'object' ? (row._count._all ?? 0) : 0)
const statusCounts = (groups: readonly StatusGroup[]) => {
  const of = (status: StatusGroup['status']) => groups.filter(group => group.status === status).reduce((sum, group) => sum + countAll(group), 0)
  return { PENDING: of('PENDING'), QUALIFIED: of('QUALIFIED') }
}
