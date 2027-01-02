import { Injectable } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import {
  adminNextStatuses,
  type AuditChange,
  bazarLinePrice,
  type Bill,
  calcBazar,
  calcLpg,
  calcMedicine,
  calcParcel,
  calcShifting,
  type ConfirmOrderInput,
  type CreateBazarOrderInput,
  type CreateLpgOrderInput,
  type CreateMedicineOrderInput,
  type CreateParcelOrderInput,
  type CreateShiftingOrderInput,
  CUSTOMER_CANCELLABLE,
  DEFAULT_PRICING,
  freeDeliveryDiscount,
  type GeoPoint,
  isoDateInBd,
  isQuotedService,
  type ListService,
  type ListMyOrdersQuery,
  type ListOrdersQuery,
  lpgCylinder,
  lpgLinePrice,
  lpgSize,
  NEW_CYLINDER_LABEL,
  type OrderDetail,
  type OrderStatsDto,
  type OrderStatsQuery,
  type OrderStatus,
  type OrderSummary,
  orderCode,
  type PagedList,
  type Paginated,
  QUOTE_EDITABLE,
  type QuoteOrderInput,
  type ScheduleInput,
  type ServiceId,
  type ShiftingQuoteInput,
  timeInBd,
  type UpdateOrderStatusInput,
  wholesalePriced,
} from '@/shared'

import type { AuditActor } from '../audit/actor'
import { AuditService } from '../audit/audit.service'
import { CatalogService } from '../catalog/catalog.service'
import { AppException } from '../common/app.exception'
import { DOMAIN_EVENTS, type OrderCreatedEvent, type OrderQuotedEvent, type OrderStatusChangedEvent, type QuotedBill } from '../common/domain-events'
import { bdDayRange, offsetArgs, pageArgs, toPage, toPaged } from '../common/pagination'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { type ReferralNews, ReferralsService } from '../referrals/referrals.service'
import { ORDER_SORT_ORDER, orderTotals, statusGroupArgs } from './order-stats'
import { orderInclude, type OrderWithRelations, summaryInclude, toOrderDetail, toOrderSummary } from './order.mapper'

const SUMMARY_MAX = 300
const clip = (text: string) => (text.length > SUMMARY_MAX ? `${text.slice(0, SUMMARY_MAX - 1)}…` : text)
const blankToNull = (value: string | undefined) => value?.trim() || null
const scheduleData = (schedule: ScheduleInput) => ({ scheduledDate: new Date(`${schedule.date}T00:00:00.000Z`), scheduledTime: schedule.time })
/** An address's optional map pin as its two columns, e.g. pinColumns('pickup', pin) → { pickupLat, pickupLng }. */
const pinColumns = <P extends string>(prefix: P, pin: GeoPoint | undefined) =>
  ({ [`${prefix}Lat`]: pin?.lat ?? null, [`${prefix}Lng`]: pin?.lng ?? null }) as Record<`${P}Lat` | `${P}Lng`, number | null>

/** What a quote reads: the lines (bazar, medicine) or the shifting details (the vehicle rent). */
const quotableInclude = { items: { orderBy: { position: 'asc' } }, shifting: true, freeDelivery: { select: { id: true } } } satisfies Prisma.OrderInclude
type QuotableOrder = Prisma.OrderGetPayload<{ include: typeof quotableInclude }>

/** An order about to be written: everything but its bill, which a free delivery may change, and its timeline. */
type NewOrder = Omit<Prisma.OrderCreateInput, 'events' | 'deliveryDiscount' | 'freeDelivery' | keyof Bill>
interface PlaceOptions {
  userId: string
  bill: Bill
  /** The customer's bill showed the delivery free, so without a free delivery the order is refused. */
  freeDelivery?: boolean | undefined
  /** Medicine: the prescription to attach. */
  uploadId?: string | undefined
}
/** An order's bill after a free delivery, and the free delivery it takes (null without one). */
interface WaivedBill {
  bill: Bill & { deliveryDiscount: number }
  freeDeliveryId: string | null
}

/**
 * Places and manages orders. Every fee and total is computed here from the current Pricing row
 * (never trusted from the client) and stored on the order as a snapshot. Customers send no prices:
 * bazar and medicine lines, and shifting's vehicle rent, are priced by staff in a quote, which the
 * customer confirms or cancels. LPG is sold at its products' exact prices, so its bill is final at once.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly events: EventEmitter2,
    private readonly audit: AuditService,
    private readonly referrals: ReferralsService,
  ) {}

  // Customer: place orders

  async createBazar(userId: string, input: CreateBazarOrderInput, actor: AuditActor): Promise<OrderDetail> {
    const wholesale = input.wholesale ?? false
    const [pricing, delivery, rate] = await Promise.all([this.catalog.getPricing(), this.listDelivery('bazar', input), this.productRates(input.items, wholesale)])
    // The bill is the fees (the delivery type's charge) until staff send the quote; a line picked from the
    // products starts at its variety's খুচরা or পাইকারি price times the amount, which staff confirm in the quote.
    const bill = calcBazar(pricing, [], delivery.fee ?? pricing.bazarDeliveryFee)
    return this.place({
      user: { connect: { id: userId } },
      service: 'bazar',
      wholesale,
      placeName: wholesale ? (input.placeName ?? null) : null,
      summary: clip(input.items.map(item => item.name).join(', ')),
      contactMobile: input.contactMobile,
      address: input.address,
      ...pinColumns('address', input.addressPin),
      note: blankToNull(input.note),
      ...delivery.columns,
      items: {
        create: input.items.map((item, index) => ({
          position: index + 1,
          name: item.name,
          quantity: item.quantity,
          variety: blankToNull(item.variety),
          price: rate(item),
        })),
      },
    }, actor, { userId, bill, freeDelivery: input.freeDelivery })
  }

  /**
   * The price a bazar line starts at, for the product the customer picked from the suggestions while
   * the line still carries its name: the variety's price times the amount (`bazarLinePrice`, as the
   * দর box showed it). Customers never send a price; an unknown or inactive product, a renamed line,
   * a variety or amount the product has no price for starts unpriced. A `wholesale` order has the
   * পাইকারি prices, of products sold so, and never a খুচরা one.
   */
  private async productRates(items: CreateBazarOrderInput['items'], wholesale: boolean): Promise<(item: CreateBazarOrderInput['items'][number]) => number | null> {
    const ids = [...new Set(items.flatMap(item => (item.productId ? [item.productId] : [])))]
    if (!ids.length) return () => null
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids }, service: 'bazar', isActive: true, ...(wholesale ? { wholesale: true } : {}) },
      select: { id: true, nameBn: true, nameEn: true, quantity: true, variants: { select: { variety: true, price: true, wholesalePrice: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
    })
    const byId = new Map(products.map(product => [product.id, wholesale ? wholesalePriced(product) : product]))
    return item => {
      const product = item.productId ? byId.get(item.productId) : undefined
      const name = item.name.trim()
      return product && (name === product.nameBn || name === product.nameEn) ? bazarLinePrice(product, item) : null
    }
  }

  async createShifting(userId: string, input: CreateShiftingOrderInput, actor: AuditActor): Promise<OrderDetail> {
    const [pricing, vehicle, user] = await Promise.all([
      this.catalog.getPricing(),
      this.prisma.vehicle.findFirst({ where: { id: input.vehicleId, isActive: true } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { mobile: true } }),
    ])
    if (!vehicle) throw AppException.badRequest('vehicle.unavailable')

    // No vehicle rent yet: the bill is labour and floors until staff price the vehicle by distance.
    const bill = calcShifting(pricing, { ...input, vehicleRate: null })
    return this.place({
      user: { connect: { id: userId } },
      service: 'shifting',
      summary: clip(`${input.loadingArea} → ${input.unloadingArea}`),
      contactMobile: user.mobile,
      note: blankToNull(input.note),
      ...scheduleData(input.schedule),
      shifting: {
        create: {
          loadingArea: input.loadingArea,
          unloadingArea: input.unloadingArea,
          ...pinColumns('loading', input.loadingPin),
          ...pinColumns('unloading', input.unloadingPin),
          vehicle: { connect: { id: vehicle.id } },
          vehicleNameBn: vehicle.nameBn,
          vehicleNameEn: vehicle.nameEn,
          vehicleRate: null,
          labourers: input.labourers,
          wagePerLabourer: pricing.wagePerLabourer,
          loadingFloor: input.loadingFloor,
          loadingRatePerFloor: pricing.loadingRatePerFloor,
          unloadingFloor: input.unloadingFloor,
          unloadingRatePerFloor: pricing.unloadingRatePerFloor,
        },
      },
    }, actor, { userId, bill })
  }

  async createMedicine(userId: string, input: CreateMedicineOrderInput, actor: AuditActor): Promise<OrderDetail> {
    const [pricing, delivery] = await Promise.all([this.catalog.getPricing(), this.listDelivery('medicine', input)])
    const bill = calcMedicine(pricing, [], delivery.fee ?? pricing.medicineDeliveryFee)
    const names = input.items.map(item => item.name).join(', ')
    return this.place(
      {
        user: { connect: { id: userId } },
        service: 'medicine',
        summary: clip(names || 'প্রেসক্রিপশন / Prescription'),
        contactMobile: input.contactMobile,
        address: input.address,
        ...pinColumns('address', input.addressPin),
        note: blankToNull(input.note),
        ...delivery.columns,
        items: {
          create: input.items.map((item, index) => ({
            position: index + 1,
            name: item.name,
            quantity: item.quantity,
            company: item.company,
            category: item.category,
            price: null,
          })),
        },
      },
      actor,
      { userId, bill, freeDelivery: input.freeDelivery, uploadId: input.prescriptionUploadId },
    )
  }

  async createParcel(userId: string, input: CreateParcelOrderInput, actor: AuditActor): Promise<OrderDetail> {
    const [pricing, user] = await Promise.all([
      this.catalog.getPricing(),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { mobile: true } }),
    ])
    return this.place({
      user: { connect: { id: userId } },
      service: 'parcel',
      summary: clip(`${input.product} · ${input.pickupAddress} → ${input.dropoffAddress}`),
      contactMobile: user.mobile,
      note: blankToNull(input.note),
      ...scheduleData(input.schedule),
      parcel: {
        create: {
          product: input.product,
          weight: blankToNull(input.weight),
          pickupAddress: input.pickupAddress,
          dropoffAddress: input.dropoffAddress,
          ...pinColumns('pickup', input.pickupPin),
          ...pinColumns('dropoff', input.dropoffPin),
          receiverMobile: input.receiverMobile,
        },
      },
    }, actor, { userId, bill: calcParcel(pricing), freeDelivery: input.freeDelivery })
  }

  /**
   * LPG: products at their exact prices, so the bill is final when the order is placed (no quote).
   * Everything happens in one transaction. The products are locked first (FOR SHARE), so staff can't
   * change a price between reading it and writing the order: an order has either all the old prices or
   * all the new ones. The customer sends the total they saw; if the bill is no longer that,
   * nothing is written (lpg.price_changed) and the form shows the new one.
   */
  async createLpg(userId: string, input: CreateLpgOrderInput, actor: AuditActor): Promise<OrderDetail> {
    const order = await this.prisma.$transaction(async tx => {
      const lines = await this.lpgLines(tx, input.items)
      const delivery = await this.listDelivery('lpg', input, tx)
      const bill = calcLpg(DEFAULT_PRICING, lines, delivery.fee ?? DEFAULT_PRICING.lpgDeliveryFee)
      const waived = await this.waive(tx, 'lpg', { userId, bill, freeDelivery: input.freeDelivery })
      // An app from before free deliveries doesn't know of the waiver: it sends, and showed, the bill without it.
      const seen = input.total === waived.bill.total || (!input.freeDelivery && input.total === bill.total)
      if (!seen) throw AppException.conflict('lpg.price_changed')
      return this.write(tx, {
        user: { connect: { id: userId } },
        service: 'lpg',
        summary: clip(lines.map(line => `${[line.name, line.variety].filter(Boolean).join(' ')} × ${line.count}`).join(', ')),
        contactMobile: input.contactMobile,
        address: input.address,
        ...pinColumns('address', input.addressPin),
        note: blankToNull(input.note),
        ...delivery.columns,
        items: { create: lines.map((line, index) => ({ ...line, position: index + 1, quantity: `${line.count} pcs`, price: lpgLinePrice(line) })) },
      }, actor, waived)
    })
    return this.placed(order)
  }

  /**
   * The LPG lines with their products' names, sizes and prices now, the products locked until the order
   * is written. A new cylinder is a gas company's size at its cylinder price, saved under the form's
   * name for it: "নতুন সিলিন্ডার + গ্যাস", "আই গ্যাস 12 kg".
   */
  private async lpgLines(tx: Prisma.TransactionClient, items: CreateLpgOrderInput['items']) {
    const ids = [...new Set(items.map(item => item.productId))]
    // By id, so two orders locking the same products never wait for each other in a circle.
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ANY(${ids}) ORDER BY id FOR SHARE`
    const products = await tx.product.findMany({
      where: { id: { in: ids }, service: 'lpg', isActive: true },
      select: { id: true, nameBn: true, lpgKind: true, variants: { select: { variety: true, price: true, cylinderPrice: true } } },
    })
    const byId = new Map(products.map(product => [product.id, product]))
    return items.map(item => {
      const product = byId.get(item.productId)
      if (item.newCylinder) {
        const cylinder = product?.lpgKind === 'GAS' ? lpgCylinder(product.variants, item.variety) : null
        if (!product || !cylinder) throw AppException.conflict('lpg.unavailable')
        const variety = [product.nameBn, cylinder.variety].filter(Boolean).join(' ')
        return { productId: product.id, name: NEW_CYLINDER_LABEL.bn, variety, unitPrice: cylinder.cylinderPrice, count: item.count }
      }
      const size = product && lpgSize(product.variants, item.variety)
      if (!size) throw AppException.conflict('lpg.unavailable')
      return { productId: product.id, name: product.nameBn, variety: size.variety, unitPrice: size.price, count: item.count }
    })
  }

  /**
   * A new bazar, medicine or LPG order's delivery type (the customer's choice, or the default), its charge,
   * and the columns it writes: the schedule (today and now for এখনই, else the one sent, which is then
   * required) and the type's names as they are now.
   */
  private async listDelivery(service: ListService, input: { deliveryOptionId?: string | undefined; schedule?: ScheduleInput | undefined }, tx?: Prisma.TransactionClient) {
    const option = await this.catalog.resolveDeliveryOption(service, input.deliveryOptionId, tx)
    const now = new Date()
    const schedule = option?.asap ? { date: isoDateInBd(now), time: timeInBd(now) } : input.schedule
    if (!schedule) throw AppException.badRequest('schedule.required')
    return {
      fee: option?.fee ?? null,
      columns: {
        ...scheduleData(schedule),
        ...(option ? { deliveryOption: { connect: { id: option.id } }, deliveryOptionBn: option.nameBn, deliveryOptionEn: option.nameEn, deliveryAsap: option.asap } : {}),
      },
    }
  }

  /** Places an order in its own transaction, using up a free delivery if the customer has one, then announces it. */
  private async place(data: NewOrder, actor: AuditActor, options: PlaceOptions): Promise<OrderDetail> {
    return this.placed(
      await this.prisma.$transaction(async tx => {
        const waived = await this.waive(tx, data.service, options)
        return this.write(tx, data, actor, waived, options.uploadId ? { uploadId: options.uploadId, ownerId: options.userId } : undefined)
      }),
    )
  }

  /**
   * The bill after the customer's free delivery, if they have one that works on this service: it waives
   * the delivery charge (or up to the program's limit) and is theirs until `write` ties it to the order.
   */
  private async waive(tx: Prisma.TransactionClient, service: ServiceId, { userId, bill, freeDelivery }: PlaceOptions): Promise<WaivedBill> {
    const free = await this.referrals.reserve(tx, userId, service, bill.deliveryFee)
    if (!free) {
      if (freeDelivery) throw AppException.conflict('free_delivery.unavailable')
      return { bill: { ...bill, deliveryDiscount: 0 }, freeDeliveryId: null }
    }
    return {
      bill: { ...bill, deliveryFee: bill.deliveryFee - free.discount, deliveryDiscount: free.discount, total: bill.total - free.discount },
      freeDeliveryId: free.id,
    }
  }

  /** Writes the order, its first timeline entry, its history entry and (for medicine) claims the prescription upload, in the caller's transaction. */
  private async write(tx: Prisma.TransactionClient, data: NewOrder, actor: AuditActor, { bill, freeDeliveryId }: WaivedBill, attach?: { uploadId: string; ownerId: string }): Promise<OrderWithRelations> {
    const created = await tx.order.create({ data: { ...data, ...bill, events: { create: { to: 'PENDING', actor: 'CUSTOMER' } } } })
    if (freeDeliveryId) await this.referrals.use(tx, freeDeliveryId, created.id)
    if (attach) {
      const { count } = await tx.upload.updateMany({
        where: { id: attach.uploadId, ownerId: attach.ownerId, orderId: null },
        data: { orderId: created.id },
      })
      if (count !== 1) throw AppException.badRequest('upload.missing')
    }
    await this.audit.record({
      action: 'ORDER_CREATED',
      actor,
      entity: { type: 'ORDER', id: created.id, label: orderCode(created.number) },
      // Bazar, medicine and shifting have no total until staff price them.
      meta: { service: created.service, ...(created.wholesale ? { wholesale: true } : {}), ...(created.deliveryDiscount ? { deliveryDiscount: created.deliveryDiscount } : {}), ...(isQuotedService(created.service) ? {} : { total: created.total }) },
    }, tx)
    return tx.order.findUniqueOrThrow({ where: { id: created.id }, include: orderInclude })
  }

  /** After the commit: tells the rest of the app about the new order (staff notifications). */
  private placed(order: OrderWithRelations): OrderDetail {
    this.events.emit(DOMAIN_EVENTS.orderCreated, { order } satisfies OrderCreatedEvent)
    return toOrderDetail(order)
  }

  // Customer: history

  async listMine(userId: string, query: ListMyOrdersQuery): Promise<Paginated<OrderSummary>> {
    const rows = await this.prisma.order.findMany({
      where: { userId, ...(query.service ? { service: query.service } : {}) },
      include: summaryInclude,
      ...pageArgs(query.cursor, query.limit),
    })
    return toPage(rows, query.limit, row => toOrderSummary(row))
  }

  async getMine(userId: string, id: string): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({ where: { id, userId }, include: orderInclude })
    if (!order) throw AppException.notFound()
    return toOrderDetail(order)
  }

  async cancelMine(userId: string, id: string, actor: AuditActor): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({ where: { id, userId }, select: { status: true } })
    if (!order) throw AppException.notFound()
    if (!CUSTOMER_CANCELLABLE.includes(order.status)) throw AppException.badRequest('order.not_cancellable')
    const updated = await this.changeStatus(id, order.status, 'CANCELLED', { actor, note: null })
    return toOrderDetail(updated)
  }

  /**
   * The customer accepts the staff's prices: QUOTED → BOOKED, and the bill is final. `quoteVersion`
   * and `total` name the quote they saw; if staff sent a new one in the meantime (even with the same
   * total), nothing changes (order.quote_changed).
   */
  async confirmMine(userId: string, id: string, input: ConfirmOrderInput, actor: AuditActor): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({ where: { id, userId }, select: { status: true, total: true, quoteVersion: true } })
    if (!order) throw AppException.notFound()
    if (order.status !== 'QUOTED') throw AppException.badRequest('order.bad_transition')
    if (order.total !== input.total || order.quoteVersion !== input.quoteVersion) throw AppException.conflict('order.quote_changed')
    const updated = await this.changeStatus(id, 'QUOTED', 'BOOKED', { actor, note: null }, { total: input.total, quoteVersion: input.quoteVersion })
    return toOrderDetail(updated)
  }

  // Admin

  async list(query: ListOrdersQuery): Promise<PagedList<OrderSummary>> {
    const where = this.adminWhere(query)
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({ where, include: summaryInclude, orderBy: ORDER_SORT_ORDER[query.sort ?? 'newest'], ...offsetArgs(query.page, query.limit) }),
      this.prisma.order.count({ where }),
    ])
    return toPaged(rows, total, query, row => toOrderSummary(row, true))
  }

  /** Counts per status and confirmed revenue for the orders the list's filters match, whatever their status. */
  async stats(query: OrderStatsQuery): Promise<OrderStatsDto> {
    const groups = await this.prisma.order.groupBy(statusGroupArgs(this.adminWhere(query)))
    return orderTotals(groups)
  }

  async get(id: string): Promise<OrderDetail> {
    const order = await this.prisma.order.findUnique({ where: { id }, include: orderInclude })
    if (!order) throw AppException.notFound()
    return toOrderDetail(order, true)
  }

  async updateStatus(actor: AuditActor, id: string, input: UpdateOrderStatusInput): Promise<OrderDetail> {
    const order = await this.prisma.order.findUnique({ where: { id }, select: { status: true, service: true } })
    if (!order) throw AppException.notFound()
    if (!adminNextStatuses(order.service, order.status).includes(input.status)) throw AppException.badRequest('order.bad_transition')
    const updated = await this.changeStatus(id, order.status, input.status, { actor, note: blankToNull(input.note) })
    return toOrderDetail(updated, true)
  }

  /**
   * Staff price a bazar or medicine order: every line gets a price, unavailable lines can be
   * removed and new ones added (a prescription's medicines), and the shopping fee and delivery
   * charge can be changed from the Catalog's (medicine has no shopping fee). The order becomes
   * QUOTED and the customer is asked to confirm or cancel. Staff may send a new price while it is
   * QUOTED; once the customer confirms, the bill is locked (order.bill_locked). Customers' own
   * lines keep their name and quantity: only the price (and order) of an existing line changes.
   * `deliveryFee` is the real charge: a free delivery on the order comes off it here.
   */
  async quote(actor: AuditActor, id: string, input: QuoteOrderInput): Promise<OrderDetail> {
    return this.sendQuote(actor, id, ['bazar', 'medicine'], input.note, async (tx, current) => {
      const serviceFee = input.serviceFee ?? current.serviceFee
      const chargeBefore = current.deliveryFee + current.deliveryDiscount
      const charge = input.deliveryFee ?? chargeBefore
      const deliveryDiscount = current.freeDelivery ? freeDeliveryDiscount(charge, current.service, await this.catalog.getReferralProgram(tx)) : 0
      if (current.service === 'medicine' && serviceFee !== 0) throw AppException.badRequest('quote.fees')

      const existing = new Map(current.items.map(item => [item.id, item]))
      const kept = new Set<string>()
      const changes: AuditChange[] = []
      for (const [index, line] of input.items.entries()) {
        if (line.id) {
          const before = existing.get(line.id)
          if (!before || kept.has(line.id)) throw AppException.badRequest('validation')
          kept.add(line.id)
          await tx.orderItem.update({ where: { id: line.id }, data: { position: index + 1, price: line.price } })
          if (before.price !== line.price) changes.push({ field: 'item.price', label: before.name, from: before.price, to: line.price })
        } else {
          await tx.orderItem.create({
            data: {
              orderId: id,
              position: index + 1,
              name: line.name,
              quantity: line.quantity,
              variety: blankToNull(line.variety),
              company: blankToNull(line.company),
              category: blankToNull(line.category),
              price: line.price,
            },
          })
          changes.push({ field: 'item.added', label: `${line.name} (${line.quantity})`, from: null, to: line.price })
        }
      }
      for (const item of current.items) {
        if (kept.has(item.id)) continue
        await tx.orderItem.delete({ where: { id: item.id } })
        changes.push({ field: 'item.removed', label: `${item.name} (${item.quantity})`, from: item.price, to: null })
      }

      if (serviceFee !== current.serviceFee) changes.push({ field: 'serviceFee', from: current.serviceFee, to: serviceFee })
      if (charge !== chargeBefore) changes.push({ field: 'deliveryFee', from: chargeBefore, to: charge })
      if (deliveryDiscount !== current.deliveryDiscount) changes.push({ field: 'deliveryDiscount', from: current.deliveryDiscount, to: deliveryDiscount })
      return { itemsTotal: input.items.reduce((sum, line) => sum + line.price, 0), serviceFee, deliveryFee: charge - deliveryDiscount, deliveryDiscount, changes }
    })
  }

  /**
   * Staff price a shifting order's vehicle by the distance between its loading and unloading areas
   * (the vehicle's Catalog rate is only where they start). Labour and floors keep the Catalog rates
   * the order was placed with. As with a bazar quote, the customer confirms or cancels, staff may
   * send a new price while it is QUOTED, and the bill is locked once the customer confirms.
   */
  async quoteShifting(actor: AuditActor, id: string, input: ShiftingQuoteInput): Promise<OrderDetail> {
    return this.sendQuote(actor, id, ['shifting'], input.note, async (tx, current) => {
      if (!current.shifting) throw AppException.badRequest('validation')
      const before = current.shifting.vehicleRate
      await tx.shiftingDetail.update({ where: { orderId: id }, data: { vehicleRate: input.vehicleRate } })
      return {
        itemsTotal: input.vehicleRate,
        serviceFee: current.serviceFee,
        deliveryFee: current.deliveryFee,
        deliveryDiscount: current.deliveryDiscount,
        changes: before === input.vehicleRate ? [] : [{ field: 'vehicleRate', from: before, to: input.vehicleRate }],
      }
    })
  }

  /**
   * Sends a quote for one of `services`. `price` writes that service's part (the lines, or the
   * vehicle rent) and returns the new bill and what changed in it; then the order becomes QUOTED with
   * a new quoteVersion, the timeline and the history log record it, and the customer is notified.
   */
  private async sendQuote(
    actor: AuditActor,
    id: string,
    services: readonly ServiceId[],
    rawNote: string | undefined,
    price: (tx: Prisma.TransactionClient, current: QuotableOrder) => Promise<Omit<QuotedBill, 'total'> & { deliveryDiscount: number; changes: AuditChange[] }>,
  ): Promise<OrderDetail> {
    const { order, from, previous } = await this.prisma.$transaction(async tx => {
      // Hold the row until commit: a confirm arriving now waits, then sees the new version and fails.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id} FOR UPDATE`
      const current = await tx.order.findUnique({ where: { id }, include: quotableInclude })
      if (!current) throw AppException.notFound()
      if (!services.includes(current.service)) throw AppException.badRequest('validation')
      if (!QUOTE_EDITABLE.includes(current.status)) throw AppException.badRequest('order.bill_locked')

      const { changes, ...bill } = await price(tx, current)
      const total = bill.itemsTotal + bill.serviceFee + bill.deliveryFee
      if (total !== current.total) changes.push({ field: 'total', from: current.total, to: total })
      await tx.order.update({ where: { id }, data: { ...bill, total, status: 'QUOTED', quoteVersion: { increment: 1 } } })

      const note = blankToNull(rawNote)
      const entity = { type: 'ORDER' as const, id, label: orderCode(current.number) }
      // Every quote is a step in the customer's timeline (a new price shows as "Price sent" again).
      await tx.orderStatusEvent.create({ data: { orderId: id, from: current.status, to: 'QUOTED', note, actor: actor.type, adminId: actor.type === 'ADMIN' ? actor.id : null } })
      if (changes.length) await this.audit.record({ action: 'ORDER_BILL_UPDATED', actor, entity, changes, note }, tx)
      if (current.status !== 'QUOTED') {
        await this.audit.record({ action: 'ORDER_STATUS_CHANGED', actor, entity, changes: [{ field: 'status', from: current.status, to: 'QUOTED' }], note }, tx)
      }
      return {
        order: await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude }),
        from: current.status,
        previous: { itemsTotal: current.itemsTotal, serviceFee: current.serviceFee, deliveryFee: current.deliveryFee, total: current.total },
      }
    })
    this.events.emit(DOMAIN_EVENTS.orderQuoted, { order, from, previous, note: blankToNull(rawNote) } satisfies OrderQuotedEvent)
    return toOrderDetail(order, true)
  }

  /**
   * Moves an order between statuses and records it in the timeline and the history log. The update
   * only applies if the status is still `from` (and, for a confirm, the quote is still the one the
   * customer saw), so two people acting at once can't both succeed. A cancelled order gives its free
   * delivery back, and a booked or completed one may make the customer count for the friend who
   * brought them (refer & share).
   */
  private async changeStatus(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    by: { actor: AuditActor; note: string | null },
    expect?: { total: number; quoteVersion: number },
  ): Promise<OrderWithRelations> {
    const { order, news } = await this.prisma.$transaction(async tx => {
      const { count } = await tx.order.updateMany({ where: { id, status: from, ...expect }, data: { status: to } })
      if (count !== 1) {
        const now = expect ? await tx.order.findUnique({ where: { id }, select: { status: true } }) : null
        throw AppException.conflict(now?.status === from ? 'order.quote_changed' : 'order.bad_transition')
      }
      const adminId = by.actor.type === 'ADMIN' ? by.actor.id : null
      await tx.orderStatusEvent.create({ data: { orderId: id, from, to, note: by.note, actor: by.actor.type, adminId } })
      let updated = await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude })
      // Cancelled, or booked with a bill whose delivery staff made free anyway: the free delivery wasn't used.
      if (updated.freeDelivery && (to === 'CANCELLED' || (to === 'BOOKED' && !updated.deliveryDiscount))) {
        await this.referrals.giveBack(tx, id)
        updated = { ...updated, freeDelivery: null }
      }
      await this.audit.record({
        action: 'ORDER_STATUS_CHANGED',
        actor: by.actor,
        entity: { type: 'ORDER', id, label: orderCode(updated.number) },
        changes: [{ field: 'status', from, to }],
        note: by.note,
      }, tx)
      const news: ReferralNews[] = to === 'BOOKED' || to === 'COMPLETED' ? await this.referrals.qualify(tx, updated, to === 'BOOKED' ? 'booked' : 'completed') : []
      return { order: updated, news }
    })
    this.events.emit(DOMAIN_EVENTS.orderStatusChanged, { order, from, to, note: by.note, by: by.actor.type } satisfies OrderStatusChangedEvent)
    this.referrals.announce(news)
    return order
  }

  private adminWhere(query: OrderStatsQuery & { status?: OrderStatus }): Prisma.OrderWhereInput {
    const where: Prisma.OrderWhereInput = {
      ...(query.service ? { service: query.service } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { userId: query.customerId } : {}),
    }
    if (query.dateBy === 'scheduled') {
      // A @db.Date column: compare calendar days, not instants.
      if (query.from || query.to) {
        where.scheduledDate = { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) }
      }
    } else {
      const createdAt = bdDayRange(query.from, query.to)
      if (createdAt) where.createdAt = createdAt
    }
    if (query.q) {
      const code = /^(?:pa-?)?(\d{1,9})$/i.exec(query.q)
      where.OR = [
        ...(code ? [{ number: Number(code[1]) }] : []),
        { summary: { contains: query.q, mode: 'insensitive' } },
        { contactMobile: { contains: query.q } },
        { user: { name: { contains: query.q, mode: 'insensitive' } } },
        { user: { mobile: { contains: query.q } } },
      ]
    }
    return where
  }
}
