import { Injectable } from '@nestjs/common'
import {
  type CatalogDto,
  type CustomerAuthInput,
  type CustomerAuthSettings,
  DEFAULT_DELIVERY_HOURS,
  DEFAULT_PRICING,
  defaultDeliveryOption,
  type DeliveryHours,
  type DeliveryHoursInput,
  DEFAULT_REFERRAL_PROGRAM,
  type DeliveryOptionDto,
  type DeliveryOptionInput,
  formatDeliveryWindows,
  LIST_SERVICES,
  type ListService,
  parseDeliveryWindows,
  type Pricing,
  type PricingInput,
  type ReferralProgram,
  referralProgramSchema,
  SERVICE_IDS,
  SERVICE_LABELS,
  type ServiceId,
  type SupportSettings,
  type SupportSettingsInput,
  type UpdateDeliveryOptionInput,
  type UpdateVehicleInput,
  type VehicleDto,
  type VehicleInput,
} from '@/shared'

import type { AuditActor } from '../audit/actor'
import { AuditService } from '../audit/audit.service'
import { diffChanges } from '../audit/diff'
import { AppException } from '../common/app.exception'
import type { DeliveryOption, Prisma, Vehicle } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

export const SUPPORT_KEYS = { phone: 'support.phone', whatsapp: 'support.whatsapp' } as const

/** "on" asks customers for a password; anything else (or no row) lets them in with the mobile number alone. */
export const CUSTOMER_PASSWORD_KEY = 'auth.customerPassword'

/** Refer & share's rules as JSON (ReferralProgram); DEFAULT_REFERRAL_PROGRAM until staff save them. */
export const REFERRAL_PROGRAM_KEY = 'referral.program'

/** One Setting row per service, e.g. delivery.bazar = "08:00-10:00,18:00-21:00" (empty: any time). */
export const DELIVERY_HOURS_KEYS = Object.fromEntries(SERVICE_IDS.map(service => [service, `delivery.${service}`])) as Record<ServiceId, string>

/** The windows as the history log shows them: { bazarHours: "08:00-10:00,18:00-21:00", … }. */
const hoursForAudit = (hours: DeliveryHours): Record<string, string> => Object.fromEntries(SERVICE_IDS.map(service => [`${service}Hours`, formatDeliveryWindows(hours[service])]))

/** Placeholder support line until an admin sets the real one in Catalog. */
export const DEFAULT_SUPPORT: SupportSettings = { phone: '+8801700000000', whatsapp: 'https://wa.me/8801700000000' }

/** What ফি ও রেট stores (the bazar, medicine and LPG delivery charges are their delivery types'). */
export const PRICING_FIELDS = [
  'bazarShoppingFee',
  'parcelDeliveryFee',
  'wagePerLabourer',
  'loadingRatePerFloor',
  'unloadingRatePerFloor',
] as const satisfies readonly (keyof Pricing)[]

export const VEHICLE_FIELDS = ['nameBn', 'nameEn', 'rate', 'isActive', 'sortOrder'] as const satisfies readonly (keyof Vehicle)[]

export const DELIVERY_OPTION_FIELDS = ['nameBn', 'nameEn', 'fee', 'asap', 'isActive', 'sortOrder'] as const satisfies readonly (keyof DeliveryOption)[]

/** Delivery types in the order the forms list them. */
const DELIVERY_OPTION_ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] satisfies Prisma.DeliveryOptionOrderByWithRelationInput[]

const toDeliveryOptionDto = (option: DeliveryOption): DeliveryOptionDto => ({
  id: option.id,
  service: option.service as ListService,
  name: { bn: option.nameBn, en: option.nameEn },
  fee: option.fee,
  asap: option.asap,
  isActive: option.isActive,
  sortOrder: option.sortOrder,
})

/** "Fresh market: Emergency": the history log's name for a delivery type (both services have a Normal). */
const deliveryOptionLabel = (option: Pick<DeliveryOption, 'service' | 'nameEn'>) => `${SERVICE_LABELS[option.service].en}: ${option.nameEn}`

const toVehicleDto = (vehicle: Vehicle): VehicleDto => ({
  id: vehicle.id,
  slug: vehicle.slug,
  name: { bn: vehicle.nameBn, en: vehicle.nameEn },
  rate: vehicle.rate,
  isActive: vehicle.isActive,
  sortOrder: vehicle.sortOrder,
})

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'vehicle'

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * The current fees. Falls back to the sketch defaults if the database was never seeded. The bazar,
   * medicine and LPG delivery charges are each service's default delivery type's.
   */
  async getPricing(): Promise<Pricing> {
    return this.pricingWith(await this.getDeliveryOptions())
  }

  private async pricingWith(options: Record<ListService, DeliveryOptionDto[]>): Promise<Pricing> {
    const row = await this.prisma.pricing.findUnique({ where: { id: 1 } })
    const stored = row ? { bazarShoppingFee: row.bazarShoppingFee, parcelDeliveryFee: row.parcelDeliveryFee, wagePerLabourer: row.wagePerLabourer, loadingRatePerFloor: row.loadingRatePerFloor, unloadingRatePerFloor: row.unloadingRatePerFloor } : {}
    return {
      ...DEFAULT_PRICING,
      ...stored,
      bazarDeliveryFee: defaultDeliveryOption(options.bazar.filter(option => option.isActive))?.fee ?? DEFAULT_PRICING.bazarDeliveryFee,
      medicineDeliveryFee: defaultDeliveryOption(options.medicine.filter(option => option.isActive))?.fee ?? DEFAULT_PRICING.medicineDeliveryFee,
      lpgDeliveryFee: defaultDeliveryOption(options.lpg.filter(option => option.isActive))?.fee ?? DEFAULT_PRICING.lpgDeliveryFee,
    }
  }

  /** Each list service's delivery types in list order: the active ones, or for the admin panel all of them. */
  async getDeliveryOptions(includeInactive = false): Promise<Record<ListService, DeliveryOptionDto[]>> {
    const rows = await this.prisma.deliveryOption.findMany({
      where: { service: { in: [...LIST_SERVICES] }, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: DELIVERY_OPTION_ORDER,
    })
    const options = rows.map(toDeliveryOptionDto)
    return Object.fromEntries(LIST_SERVICES.map(service => [service, options.filter(option => option.service === service)])) as Record<ListService, DeliveryOptionDto[]>
  }

  /**
   * The delivery type a new bazar, medicine or LPG order gets: the one the customer chose, which must be
   * active (else delivery.unavailable), or with none chosen (app 1.0.0) the default. Null only when
   * the service has no active type at all (a fresh test database): the order is then placed as before
   * delivery types, with the default charge and the chosen time. Pass `tx` to read it in a transaction.
   */
  async resolveDeliveryOption(service: ListService, id: string | undefined, tx: Prisma.TransactionClient = this.prisma): Promise<DeliveryOption | null> {
    if (id) {
      const option = await tx.deliveryOption.findFirst({ where: { id, service, isActive: true } })
      if (!option) throw AppException.badRequest('delivery.unavailable')
      return option
    }
    const options = await tx.deliveryOption.findMany({ where: { service, isActive: true }, orderBy: DELIVERY_OPTION_ORDER })
    return defaultDeliveryOption(options) ?? null
  }

  async getSupport(): Promise<SupportSettings> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: Object.values(SUPPORT_KEYS) } } })
    const value = (key: string) => rows.find(row => row.key === key)?.value
    return { phone: value(SUPPORT_KEYS.phone) ?? DEFAULT_SUPPORT.phone, whatsapp: value(SUPPORT_KEYS.whatsapp) ?? DEFAULT_SUPPORT.whatsapp }
  }

  /** The ডেলিভারি টাইম windows per service. A service with no row yet keeps its default. */
  async getDeliveryHours(): Promise<DeliveryHours> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: Object.values(DELIVERY_HOURS_KEYS) } } })
    return Object.fromEntries(
      SERVICE_IDS.map(service => {
        const row = rows.find(setting => setting.key === DELIVERY_HOURS_KEYS[service])
        return [service, row ? parseDeliveryWindows(row.value) : DEFAULT_DELIVERY_HOURS[service]]
      }),
    ) as DeliveryHours
  }

  /** Whether customers need a password to sign up and log in. Off until the super admin turns it on. */
  async getCustomerAuth(): Promise<CustomerAuthSettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: CUSTOMER_PASSWORD_KEY } })
    return { password: row?.value === 'on' }
  }

  /** Refer & share's rules (changed on /admin/referrals). Pass `tx` to read them in a transaction. */
  async getReferralProgram(tx: Prisma.TransactionClient = this.prisma): Promise<ReferralProgram> {
    const row = await tx.setting.findUnique({ where: { key: REFERRAL_PROGRAM_KEY } })
    if (!row) return DEFAULT_REFERRAL_PROGRAM
    // Over the defaults, so a rule added later has a value in a row saved before it.
    return referralProgramSchema.parse({ ...DEFAULT_REFERRAL_PROGRAM, ...(JSON.parse(row.value) as Partial<ReferralProgram>) })
  }

  /** Customers see active vehicles only; the admin panel sees all of them. */
  async getCatalog(includeInactive = false): Promise<CatalogDto> {
    const deliveryOptions = await this.getDeliveryOptions(includeInactive)
    const [pricing, vehicles, support, deliveryHours, customerAuth, referral] = await Promise.all([
      this.pricingWith(deliveryOptions),
      this.prisma.vehicle.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      this.getSupport(),
      this.getDeliveryHours(),
      this.getCustomerAuth(),
      this.getReferralProgram(),
    ])
    return { pricing, vehicles: vehicles.map(toVehicleDto), support, deliveryHours, customerAuth, deliveryOptions, referral }
  }

  async updatePricing(input: PricingInput, actor: AuditActor): Promise<Pricing> {
    await this.prisma.$transaction(async tx => {
      const before = await tx.pricing.findUnique({ where: { id: 1 } })
      await tx.pricing.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input })
      const changes = diffChanges(before, input, PRICING_FIELDS)
      if (changes.length) await this.audit.record({ action: 'PRICING_UPDATED', actor, entity: { type: 'PRICING' }, changes }, tx)
    })
    return this.getPricing()
  }

  async createDeliveryOption(input: DeliveryOptionInput, actor: AuditActor): Promise<DeliveryOptionDto> {
    const option = await this.prisma.$transaction(async tx => {
      const created = await tx.deliveryOption.create({ data: input })
      await this.audit.record({
        action: 'DELIVERY_OPTION_CREATED',
        actor,
        entity: { type: 'DELIVERY_OPTION', id: created.id, label: deliveryOptionLabel(created) },
        changes: diffChanges(null, created, DELIVERY_OPTION_FIELDS),
        meta: { service: created.service },
      }, tx)
      return created
    })
    return toDeliveryOptionDto(option)
  }

  /** Turning off a service's last active type is refused (delivery.last_option): the forms always need one. */
  async updateDeliveryOption(id: string, input: UpdateDeliveryOptionInput, actor: AuditActor): Promise<DeliveryOptionDto> {
    const option = await this.prisma.$transaction(async tx => {
      const before = await tx.deliveryOption.findUnique({ where: { id } })
      if (!before) throw AppException.notFound()
      if (before.isActive && input.isActive === false) await this.keepOneActive(tx, before)
      const updated = await tx.deliveryOption.update({ where: { id }, data: input })
      const changes = diffChanges(before, input, DELIVERY_OPTION_FIELDS)
      if (changes.length) {
        await this.audit.record({ action: 'DELIVERY_OPTION_UPDATED', actor, entity: { type: 'DELIVERY_OPTION', id, label: deliveryOptionLabel(updated) }, changes, meta: { service: updated.service } }, tx)
      }
      return updated
    })
    return toDeliveryOptionDto(option)
  }

  /** Orders placed with it keep its name (their snapshot); deleting a service's last active type is refused. */
  async deleteDeliveryOption(id: string, actor: AuditActor): Promise<void> {
    await this.prisma.$transaction(async tx => {
      const before = await tx.deliveryOption.findUnique({ where: { id } })
      if (!before) throw AppException.notFound()
      if (before.isActive) await this.keepOneActive(tx, before)
      await tx.deliveryOption.delete({ where: { id } })
      await this.audit.record({ action: 'DELIVERY_OPTION_DELETED', actor, entity: { type: 'DELIVERY_OPTION', id, label: deliveryOptionLabel(before) }, meta: { service: before.service } }, tx)
    })
  }

  /** Refuses to leave the option's service without an active delivery type. Locks the service's rows so two staff can't each remove one of the last two. */
  private async keepOneActive(tx: Prisma.TransactionClient, option: DeliveryOption) {
    await tx.$queryRaw`SELECT "id" FROM "DeliveryOption" WHERE "service" = ${option.service}::"ServiceId" FOR UPDATE`
    const others = await tx.deliveryOption.count({ where: { service: option.service, isActive: true, id: { not: option.id } } })
    if (others === 0) throw AppException.badRequest('delivery.last_option')
  }

  async createVehicle(input: VehicleInput, actor: AuditActor): Promise<VehicleDto> {
    const base = slugify(input.nameEn)
    const vehicle = await this.prisma.$transaction(async tx => {
      const clashes = await tx.vehicle.count({ where: { slug: { startsWith: base } } })
      const created = await tx.vehicle.create({ data: { ...input, slug: clashes ? `${base}-${clashes + 1}` : base } })
      await this.audit.record({
        action: 'VEHICLE_CREATED',
        actor,
        entity: { type: 'VEHICLE', id: created.id, label: created.nameEn },
        changes: diffChanges(null, created, VEHICLE_FIELDS),
      }, tx)
      return created
    })
    return toVehicleDto(vehicle)
  }

  async updateVehicle(id: string, input: UpdateVehicleInput, actor: AuditActor): Promise<VehicleDto> {
    const vehicle = await this.prisma.$transaction(async tx => {
      const before = await tx.vehicle.findUnique({ where: { id } })
      if (!before) throw AppException.notFound()
      const updated = await tx.vehicle.update({ where: { id }, data: input })
      const changes = diffChanges(before, input, VEHICLE_FIELDS)
      if (changes.length) await this.audit.record({ action: 'VEHICLE_UPDATED', actor, entity: { type: 'VEHICLE', id, label: updated.nameEn }, changes }, tx)
      return updated
    })
    return toVehicleDto(vehicle)
  }

  async updateSupport(input: SupportSettingsInput, actor: AuditActor): Promise<SupportSettings> {
    const before = await this.getSupport()
    await this.prisma.$transaction(async tx => {
      for (const field of ['phone', 'whatsapp'] as const) {
        const key = SUPPORT_KEYS[field]
        await tx.setting.upsert({ where: { key }, create: { key, value: input[field] }, update: { value: input[field] } })
      }
      const changes = diffChanges(before, input, ['phone', 'whatsapp'])
      if (changes.length) await this.audit.record({ action: 'SUPPORT_UPDATED', actor, entity: { type: 'SUPPORT' }, changes }, tx)
    })
    return input
  }

  async updateCustomerAuth(input: CustomerAuthInput, actor: AuditActor): Promise<CustomerAuthSettings> {
    const before = await this.getCustomerAuth()
    await this.prisma.$transaction(async tx => {
      const value = input.password ? 'on' : 'off'
      await tx.setting.upsert({ where: { key: CUSTOMER_PASSWORD_KEY }, create: { key: CUSTOMER_PASSWORD_KEY, value }, update: { value } })
      const changes = diffChanges(before, input, ['password'])
      if (changes.length) await this.audit.record({ action: 'CUSTOMER_AUTH_UPDATED', actor, entity: { type: 'CUSTOMER_AUTH' }, changes }, tx)
    })
    return input
  }

  async updateDeliveryHours(input: DeliveryHoursInput, actor: AuditActor): Promise<DeliveryHours> {
    const before = await this.getDeliveryHours()
    await this.prisma.$transaction(async tx => {
      for (const service of SERVICE_IDS) {
        const key = DELIVERY_HOURS_KEYS[service]
        const value = formatDeliveryWindows(input[service])
        await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
      }
      const after = hoursForAudit(input)
      const changes = diffChanges(hoursForAudit(before), after, Object.keys(after))
      if (changes.length) await this.audit.record({ action: 'DELIVERY_HOURS_UPDATED', actor, entity: { type: 'DELIVERY_HOURS' }, changes }, tx)
    })
    return this.getDeliveryHours()
  }
}
