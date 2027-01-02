import { createHash } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import type { Stream } from 'node:stream'

import { Test } from '@nestjs/testing'
import type { NestExpressApplication } from '@nestjs/platform-express'
import {
  type AdminProductDto,
  API_PREFIX,
  BUILT_IN_ROLES,
  DEFAULT_DELIVERY_HOURS,
  DEFAULT_PRICING,
  DEFAULT_REFERRAL_PROGRAM,
  DEFAULT_VEHICLES,
  isoDateInBd,
  type OrderDetail,
  type OrderSummary,
  type ProductDto,
  type ReferralProgram,
  type ReferralSummaryDto,
  SOCKET_EVENTS,
  SOCKET_NAMESPACE,
  storedPricing,
} from '@/shared'
import bcrypt from 'bcryptjs'
import { Client } from 'pg'
import { io, type Socket } from 'socket.io-client'
import request from 'supertest'

import { seedLpg } from '../prisma/seed-lpg'
import { AppModule } from '../src/server/app.module'
import { toAuditRow } from '../src/server/audit/audit.mapper'
import { configureApp } from '../src/server/bootstrap'
import { ENV, type Env } from '../src/server/config/env'
import { FCM_SENDER, FcmError, type FcmMessage, type FcmSender } from '../src/server/notifications/fcm.sender'
import { PUSH_SENDER, type PushOptions, type PushSender } from '../src/server/notifications/push.service'
import type { PushPayload } from '../src/server/notifications/web-push.channel'
import { PrismaService } from '../src/server/prisma/prisma.service'

const ADMIN = { mobile: '01700000000', password: 'admin12345' }
/** The built-in roles' ids, by the names the fixed roles had before roles became editable. */
const ROLE_ID = { SUPER_ADMIN: 'role_super_admin', MANAGER: 'role_manager', OPERATOR: 'role_operator' } as const
/** The role names history entries carry. */
const ROLE_NAME = Object.fromEntries(Object.entries(ROLE_ID).map(([key, id]) => {
  const role = BUILT_IN_ROLES.find(entry => entry.id === id)!
  return [key, { bn: role.nameBn, en: role.nameEn }]
})) as Record<keyof typeof ROLE_ID, { bn: string; en: string }>
const schedule = { date: isoDateInBd(), time: '10:00' }
/** App versions before 1.0.8 still send a map pin, so the API keeps taking them. */
const PIN = { lat: 23.807, lng: 90.3687 }
const api = (path: string) => `/${API_PREFIX}${path}`

/** Polls until `check` returns something truthy (notifications and pushes are sent after the response). */
async function waitFor<T>(check: () => T | null | undefined | false | Promise<T | null | undefined | false>, timeout = 3000): Promise<T> {
  const end = Date.now() + timeout
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error('waitFor: timed out')
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}

/** Web Push without the network: records what would be sent; endpoints in `gone` answer 410 like a dropped browser. */
const pushes: { endpoint: string; payload: PushPayload; options: PushOptions }[] = []
const gone = new Set<string>()
const recordPush: PushSender = async (target, payload, options) => {
  if (gone.has(target.endpoint)) throw Object.assign(new Error('Gone'), { statusCode: 410 })
  pushes.push({ endpoint: target.endpoint, payload: JSON.parse(payload) as PushPayload, options })
}

/** Push to the app's phones (FCM) without the network; tokens in `uninstalled` answer like a phone whose app is gone. */
const fcmMessages: FcmMessage[] = []
const uninstalled = new Set<string>()
const recordFcm: FcmSender = async message => {
  if (uninstalled.has(message.token)) throw new FcmError(404, 'UNREGISTERED', 'Requested entity was not found.')
  fcmMessages.push(message)
}

describe('Pashe Achi API (e2e)', () => {
  let app: NestExpressApplication
  let prisma: PrismaService
  let baseUrl: string

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PUSH_SENDER).useValue(recordPush).overrideProvider(FCM_SENDER).useValue(recordFcm).compile()
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false })
    configureApp(app, app.get<Env>(ENV))
    await app.listen(0)
    baseUrl = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}`
    prisma = app.get(PrismaService)

    // A clean, seeded database for every run.
    const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
    await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map(table => `"${table.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`)
    await prisma.$executeRawUnsafe(`ALTER SEQUENCE "Order_number_seq" RESTART WITH 1001`)
    // No delivery types: bazar and medicine use the Catalog defaults until 'delivery types and products' makes some.
    await prisma.pricing.create({ data: { id: 1, ...storedPricing(DEFAULT_PRICING) } })
    await prisma.vehicle.createMany({ data: DEFAULT_VEHICLES.map((vehicle, index) => ({ ...vehicle, sortOrder: index })) })
    // The truncate removed the roles the migration created.
    for (const role of BUILT_IN_ROLES) await prisma.role.create({ data: { ...role, permissions: [...role.permissions] } })
    await prisma.admin.create({ data: { name: 'Admin', mobile: ADMIN.mobile, roleId: ROLE_ID.SUPER_ADMIN, passwordHash: await bcrypt.hash(ADMIN.password, 4) } })
    // These tests sign customers in with a password; 'passwordless customer sign-in' turns it off.
    await prisma.setting.create({ data: { key: 'auth.customerPassword', value: 'on' } })
  })

  afterAll(async () => {
    await app?.close()
  })

  const signup = async (mobile: string, name = 'করিম') => {
    const agent = request.agent(app.getHttpServer())
    const response = await agent.post(api('/auth/signup')).send({ name, mobile, password: 'secret12', location: { address: 'উত্তরা, ঢাকা', ...PIN } }).expect(201)
    return { agent, body: response.body as { user: { id: string }; tokens: { accessToken: string; refreshToken: string } } }
  }
  const adminAgent = async () => {
    const agent = request.agent(app.getHttpServer())
    await agent.post(api('/admin/auth/login')).send(ADMIN).expect(200)
    return agent
  }

  describe('auth', () => {
    it('signs up, normalises the mobile and logs in with httpOnly cookies', async () => {
      const agent = request.agent(app.getHttpServer())
      const location = { address: 'মিরপুর ১০, ঢাকা', details: 'বাসা ১২', ...PIN }
      const response = await agent.post(api('/auth/signup')).send({ name: 'রহিম', mobile: '+880 1712-000001', password: 'secret12', location }).expect(201)
      expect(response.body.user).toMatchObject({ name: 'রহিম', mobile: '01712000001', points: 0, location })
      const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? [])
      expect(cookies.some(cookie => cookie.startsWith('pa_at=') && /HttpOnly/i.test(cookie))).toBe(true)
      expect(cookies.some(cookie => cookie.startsWith('pa_rt=') && /SameSite=Lax/i.test(cookie))).toBe(true)
      await agent.get(api('/auth/me')).expect(200).expect(res => expect(res.body.mobile).toBe('01712000001'))
    })

    it('keeps customers signed in for life, but ends admin sessions after REFRESH_TOKEN_TTL_DAYS', async () => {
      const { body } = await signup('01712000006')
      const refreshed = await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: body.tokens.refreshToken }).expect(200)
      const cookies = ([] as string[]).concat(refreshed.headers['set-cookie'] ?? [])
      expect(cookies.some(cookie => cookie.startsWith('pa_rt=') && cookie.includes(`Max-Age=${400 * 24 * 60 * 60}`))).toBe(true)
      const customerRows = await prisma.refreshToken.findMany({ where: { userId: body.user.id } })
      expect(customerRows).toHaveLength(2)
      expect(customerRows.every(row => row.expiresAt === null)).toBe(true)

      const login = await request(app.getHttpServer()).post(api('/admin/auth/login')).send(ADMIN).expect(200)
      const tokenHash = createHash('sha256').update(login.body.tokens.refreshToken).digest('hex')
      const adminRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash } })
      expect(adminRow.adminId).not.toBeNull()
      expect(adminRow.expiresAt?.getTime()).toBeGreaterThan(Date.now())
      await prisma.refreshToken.update({ where: { tokenHash }, data: { expiresAt: new Date(Date.now() - 1000) } })
      await request(app.getHttpServer()).post(api('/admin/auth/refresh')).send({ refreshToken: login.body.tokens.refreshToken }).expect(401)
    })

    it('rejects a duplicate mobile, a wrong password and an empty form with message codes', async () => {
      await signup('01712000002')
      await request(app.getHttpServer()).post(api('/auth/signup')).send({ name: 'x', mobile: '01712000002', password: 'secret12', location: { address: 'উত্তরা', ...PIN } }).expect(409).expect(res => expect(res.body.code).toBe('mobile.taken'))
      await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01712000002', password: 'nope-nope' }).expect(401).expect(res => expect(res.body.code).toBe('auth.invalid'))
      const empty = await request(app.getHttpServer()).post(api('/auth/login')).send({}).expect(400)
      expect(empty.body).toMatchObject({ code: 'auth.login', message: { bn: 'মোবাইল নম্বর দিন।' } })
      await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01712000002' }).expect(400).expect(res => expect(res.body.code).toBe('password.required'))
    })

    describe('passwordless customer sign-in (the super admin switch)', () => {
      const setPassword = async (agent: Awaited<ReturnType<typeof adminAgent>>, password: boolean) =>
        agent.put(api('/admin/catalog/customer-auth')).send({ password }).expect(200)

      it('lets only the super admin change it, and logs the change', async () => {
        const admin = await adminAgent()
        await admin.post(api('/admin/staff')).send({ name: 'Mou', mobile: '01912000040', password: 'manager1', roleId: ROLE_ID.MANAGER }).expect(201)
        const manager = request.agent(app.getHttpServer())
        await manager.post(api('/admin/auth/login')).send({ mobile: '01912000040', password: 'manager1' }).expect(200)
        await manager.put(api('/admin/catalog/customer-auth')).send({ password: false }).expect(403)

        await setPassword(admin, false)
        await request(app.getHttpServer()).get(api('/catalog')).expect(200).expect(res => expect(res.body.customerAuth).toEqual({ password: false }))
        const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'CUSTOMER_AUTH_UPDATED' } })
        expect(entry.entityType).toBe('CUSTOMER_AUTH')
        await setPassword(admin, true)
      })

      it('signs up and logs in with the mobile number alone while it is off', async () => {
        const { agent: existing } = await signup('01712000077')
        const admin = await adminAgent()
        await setPassword(admin, false)
        try {
          const created = await request(app.getHttpServer()).post(api('/auth/signup')).send({ name: 'সুমি', mobile: '01812000051', location: { address: 'উত্তরা, ঢাকা', ...PIN } }).expect(201)
          expect(created.body.user.mobile).toBe('01812000051')
          await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01812000051' }).expect(200)
          // Accounts that set their own password log in by number too.
          await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01712000077' }).expect(200)
          await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01812000099' }).expect(401).expect(res => expect(res.body.code).toBe('auth.no_account'))
          await request(app.getHttpServer()).post(api('/admin/auth/login')).send({ mobile: ADMIN.mobile }).expect(400).expect(res => expect(res.body.code).toBe('password.required'))
          await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01212000051' }).expect(400).expect(res => expect(res.body.code).toBe('mobile.invalid'))
        } finally {
          await setPassword(admin, true)
        }
        // Switched back on: the number-only account's password is its mobile number, and the old one still works.
        await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01812000051' }).expect(400).expect(res => expect(res.body.code).toBe('password.required'))
        await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01812000051', password: '01812000051' }).expect(200)
        await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01712000077', password: 'secret12' }).expect(200)
        await existing.get(api('/auth/me')).expect(200)
      })
    })

    it('needs the location text to sign up; the map pin is optional', async () => {
      const form = { name: 'রহিম', mobile: '01712000007', password: 'secret12' }
      await request(app.getHttpServer()).post(api('/auth/signup')).send(form).expect(400).expect(res => expect(res.body.code).toBe('location.address'))
      // Half a pin is refused.
      await request(app.getHttpServer())
        .post(api('/auth/signup'))
        .send({ ...form, location: { address: 'মিরপুর', lat: PIN.lat } })
        .expect(400)
      expect(await prisma.user.count({ where: { mobile: form.mobile } })).toBe(0)
      // The website's signup sends the typed address alone.
      const typed = await request(app.getHttpServer())
        .post(api('/auth/signup'))
        .send({ ...form, location: { address: 'বাসা ১২, মিরপুর ১০' } })
        .expect(201)
      expect(typed.body.user.location).toEqual({ address: 'বাসা ১২, মিরপুর ১০', details: '', lat: null, lng: null })
    })

    it('accepts a Bearer token instead of cookies (mobile apps)', async () => {
      const { body } = await signup('01712000003')
      await request(app.getHttpServer()).get(api('/auth/me')).set('Authorization', `Bearer ${body.tokens.accessToken}`).expect(200)
      await request(app.getHttpServer()).get(api('/auth/me')).expect(401)
    })

    it('rotates refresh tokens and revokes the family when an old one is replayed later', async () => {
      const { body } = await signup('01712000004')
      const first = await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: body.tokens.refreshToken }).expect(200)
      await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: body.tokens.refreshToken }).expect(401)
      // Pretend the replay happened long after rotation: now it counts as theft and kills the family.
      await prisma.refreshToken.updateMany({ where: { userId: body.user.id, replacedBy: { not: null } }, data: { revokedAt: new Date(Date.now() - 60_000) } })
      await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: body.tokens.refreshToken }).expect(401)
      await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: first.body.tokens.refreshToken }).expect(401)
    })

    it('logs out by revoking the refresh token', async () => {
      const { agent, body } = await signup('01712000005')
      await agent.post(api('/auth/logout')).send({}).expect(204)
      await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: body.tokens.refreshToken }).expect(401)
    })
  })

  describe('orders', () => {
    it('computes every total on the server, ignoring anything the client sends', async () => {
      const { agent } = await signup('01712000010')
      const vehicle = await prisma.vehicle.findFirstOrThrow()
      const bazar = await agent
        .post(api('/orders/bazar'))
        .send({ address: 'বাসা ১', addressPin: PIN, contactMobile: '01712000010', schedule, total: 1, items: [{ name: 'চাল', quantity: '5 কেজি', price: 450 }, { name: 'আলু', quantity: '1 কেজি', price: 80 }] })
        .expect(201)
      // Customers never price a bazar order: the prices sent are dropped and staff quote it later.
      expect(bazar.body).toMatchObject({ code: 'PA-1001', total: 230, itemsTotal: 0, serviceFee: 150, deliveryFee: 80, status: 'PENDING', canConfirm: false })
      expect(bazar.body.items.map((item: { price: number | null }) => item.price)).toEqual([null, null])
      const shifting = await agent
        .post(api('/orders/shifting'))
        .send({ loadingArea: 'মিরপুর', unloadingArea: 'উত্তরা', loadingPin: PIN, unloadingPin: PIN, schedule, vehicleId: vehicle.id, labourers: 1, loadingFloor: 1, unloadingFloor: 1, vehicleRate: 1 })
        .expect(201)
      // The vehicle rent comes later, from staff, by distance: the bill is labour and floors.
      expect(shifting.body).toMatchObject({ total: 220, itemsTotal: 0, serviceFee: 220, status: 'PENDING', shifting: { vehicleRate: null } })
      const parcel = await agent
        .post(api('/orders/parcel'))
        .send({ product: 'ব্যাগ', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111', schedule })
        .expect(201)
      expect(parcel.body.total).toBe(60)
      const medicine = await agent
        .post(api('/orders/medicine'))
        .send({ address: 'বাসা ১', addressPin: PIN, contactMobile: '01712000010', schedule, items: [{ name: 'Napa', quantity: '1 পাতা', company: 'Beximco', category: 'জ্বর', price: 100 }] })
        .expect(201)
      expect(medicine.body).toMatchObject({ total: 60, itemsTotal: 0, deliveryFee: 60 })
    })

    it('rejects past dates, incomplete rows and disabled vehicles', async () => {
      const { agent } = await signup('01712000011')
      await agent
        .post(api('/orders/bazar'))
        .send({ address: 'x', addressPin: PIN, contactMobile: '01712000011', schedule: { date: '2020-01-01', time: '10:00' }, items: [{ name: 'a', quantity: '1' }] })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('schedule.past'))
      await agent
        .post(api('/orders/bazar'))
        .send({ address: 'x', addressPin: PIN, contactMobile: '01712000011', schedule: { ...schedule, time: '12:00' }, items: [{ name: 'a', quantity: '1' }] })
        .expect(201) // any time of the day: the delivery hours are only a notice
      await agent
        .post(api('/orders/medicine'))
        .send({ address: 'x', addressPin: PIN, contactMobile: '01712000011', schedule, items: [{ name: 'Napa', quantity: '1', company: '', category: 'জ্বর', price: 5 }] })
        .expect(400)
      const hidden = await prisma.vehicle.create({ data: { slug: 'hidden', nameBn: 'x', nameEn: 'x', rate: 1, isActive: false } })
      await agent
        .post(api('/orders/shifting'))
        .send({ loadingArea: 'a', unloadingArea: 'b', loadingPin: PIN, unloadingPin: PIN, schedule, vehicleId: hidden.id, labourers: 0, loadingFloor: 0, unloadingFloor: 0 })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('vehicle.unavailable'))
    })

    it('attaches an uploaded prescription once, and checks file contents', async () => {
      const { agent } = await signup('01712000012')
      const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000', 'hex')
      const upload = await agent.post(api('/uploads/prescription')).attach('file', png, { filename: 'rx.png', contentType: 'image/png' }).expect(201)
      await agent
        .post(api('/uploads/prescription'))
        .attach('file', Buffer.from('<script>alert(1)</script> pretending'), { filename: 'rx.png', contentType: 'image/png' })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('upload.type'))
      const order = { address: 'x', addressPin: PIN, contactMobile: '01712000012', schedule, prescriptionUploadId: upload.body.id, items: [] }
      const created = await agent.post(api('/orders/medicine')).send(order).expect(201)
      expect(created.body.prescription.id).toBe(upload.body.id)
      await agent.post(api('/orders/medicine')).send(order).expect(400).expect(res => expect(res.body.code).toBe('upload.missing'))
      // Someone else can't read it.
      const other = await signup('01712000013')
      await other.agent.get(api(`/uploads/${upload.body.id}`)).expect(404)
      await agent.get(api(`/uploads/${upload.body.id}`)).expect(200).expect('content-type', /image\/png/)
    })

    it('lets a customer cancel only while pending, and only their own order', async () => {
      const { agent } = await signup('01712000014')
      const other = await signup('01712000015')
      const order = (await agent.post(api('/orders/parcel')).send({ product: 'a', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111', schedule })).body as OrderDetail
      await other.agent.post(api(`/orders/${order.id}/cancel`)).expect(404)
      const cancelled = await agent.post(api(`/orders/${order.id}/cancel`)).expect(200)
      expect(cancelled.body).toMatchObject({ status: 'CANCELLED', canCancel: false })
      await agent.post(api(`/orders/${order.id}/cancel`)).expect(400)
    })

    it('keeps a map pin when one is sent, and takes an address without one', async () => {
      const { agent } = await signup('01712000016')
      const uttara = { lat: 23.8759, lng: 90.3795 }
      const bazar = await agent
        .post(api('/orders/bazar'))
        .send({ address: 'বাসা ১', addressPin: PIN, contactMobile: '01712000016', schedule, items: [{ name: 'চাল', quantity: '5 কেজি' }] })
        .expect(201)
      expect(bazar.body.addressPin).toEqual(PIN)
      const parcel = { product: 'ব্যাগ', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, receiverMobile: '01711111111', schedule }
      const typed = await agent.post(api('/orders/parcel')).send(parcel).expect(201)
      expect(typed.body.parcel).toMatchObject({ pickupPin: PIN, dropoffPin: null })
      const placed = await agent.post(api('/orders/parcel')).send({ ...parcel, dropoffPin: uttara }).expect(201)
      expect(placed.body.parcel).toMatchObject({ pickupPin: PIN, dropoffPin: uttara })
      expect(placed.body.addressPin).toBeNull()
      await agent
        .post(api('/orders/bazar'))
        .send({ address: 'বাসা ১', addressPin: { lat: 123, lng: 90 }, contactMobile: '01712000016', schedule, items: [{ name: 'চাল', quantity: '1' }] })
        .expect(400)
    })
  })

  describe('my location', () => {
    const home = { address: 'মিরপুর ১০, ঢাকা', details: 'বাসা ১২, রোড ৩', lat: 23.8069, lng: 90.3687 }

    it('replaces the one location and writes history only for a change', async () => {
      const { agent, body } = await signup('01712000050')
      const me = await agent.get(api('/auth/me')).expect(200)
      expect(me.body.location).toEqual({ address: 'উত্তরা, ঢাকা', details: '', ...PIN })

      const updated = await agent.put(api('/me/location')).send(home).expect(200)
      expect(updated.body.location).toEqual(home)
      await agent.put(api('/me/location')).send(home).expect(200)

      const history = await prisma.auditLog.findMany({ where: { entityType: 'CUSTOMER', entityId: body.user.id, action: 'CUSTOMER_LOCATION_UPDATED' } })
      expect(history).toHaveLength(1)
      expect(history[0]!.changes).toEqual([
        { field: 'location', from: 'উত্তরা, ঢাকা', to: home.address },
        { field: 'locationDetails', from: '', to: home.details },
        { field: 'locationLat', from: PIN.lat, to: home.lat },
      ])

      const admin = await adminAgent()
      const seen = await admin.get(api(`/admin/customers/${body.user.id}`)).expect(200)
      expect(seen.body.location).toEqual(home)
    })

    it('needs the address (the pin is optional but whole), and a signed-in customer', async () => {
      const { agent } = await signup('01712000051')
      await agent
        .put(api('/me/location'))
        .send({ address: home.address, lat: home.lat })
        .expect(400)
      await agent
        .put(api('/me/location'))
        .send({ ...home, address: ' ' })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('location.address'))
      await request(app.getHttpServer()).put(api('/me/location')).send(home).expect(401)
      // The profile no longer takes a location.
      await agent.patch(api('/me')).send({ name: 'করিম', mobile: '01712000051', location: 'x' }).expect(200)
      expect((await agent.get(api('/auth/me')).expect(200)).body.location.address).toBe('উত্তরা, ঢাকা')
      // A typed address alone clears the old pin.
      const typed = await agent.put(api('/me/location')).send({ address: 'বনানী, ঢাকা' }).expect(200)
      expect(typed.body.location).toEqual({ address: 'বনানী, ঢাকা', details: '', lat: null, lng: null })
    })

    it('looks addresses up for anyone, since signup needs it', async () => {
      // Bad coordinates fail validation before any lookup, so this needs no network.
      await request(app.getHttpServer()).get(api('/geo/reverse')).query({ lat: 123, lng: 90.4 }).expect(400)
    })
  })

  describe('offers', () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000', 'hex')
    const pdf = Buffer.from('%PDF-1.4 not a picture', 'latin1')
    const today = isoDateInBd()
    const tomorrow = isoDateInBd(new Date(Date.now() + 24 * 60 * 60 * 1000))
    const staff = async (mobile: string, role: 'MANAGER' | 'OPERATOR') => {
      const admin = await adminAgent()
      await admin.post(api('/admin/staff')).send({ name: role, mobile, password: 'staffpass1', roleId: ROLE_ID[role] }).expect(201)
      const agent = request.agent(app.getHttpServer())
      await agent.post(api('/admin/auth/login')).send({ mobile, password: 'staffpass1' }).expect(200)
      return agent
    }

    it('lets managers post an offer with a picture that everyone sees while it runs', async () => {
      const operator = await staff('01912000050', 'OPERATOR')
      const manager = await staff('01912000051', 'MANAGER')
      const offer = { titleBn: 'সব সবজিতে ১০% ছাড়', bodyBn: 'আজ রাত ৯টা পর্যন্ত', service: 'bazar', startsOn: today, endsOn: today }
      await operator.post(api('/admin/offers')).send(offer).expect(403)
      await manager.post(api('/admin/offers')).send({ ...offer, endsOn: '2000-01-01' }).expect(400).expect(res => expect(res.body.code).toBe('offer.dates'))

      const created = await manager.post(api('/admin/offers')).send(offer).expect(201)
      expect(created.body).toMatchObject({ status: 'running', title: { bn: offer.titleBn, en: offer.titleBn }, body: { bn: 'আজ রাত ৯টা পর্যন্ত' }, service: 'bazar', imageUrl: null })
      await manager.put(api(`/admin/offers/${created.body.id}/image`)).attach('file', pdf, { filename: 'offer.pdf', contentType: 'application/pdf' }).expect(400).expect(res => expect(res.body.code).toBe('offer.image'))
      const withImage = await manager.put(api(`/admin/offers/${created.body.id}/image`)).attach('file', png, { filename: 'offer.png', contentType: 'image/png' }).expect(200)
      expect(withImage.body.imageUrl).toMatch(new RegExp(`^/${API_PREFIX}/admin/offers/${created.body.id}/image\\?v=\\d+$`))

      // Public: no sign-in needed (the landing page).
      const later = await manager.post(api('/admin/offers')).send({ ...offer, titleBn: 'আগামীকালের অফার', startsOn: tomorrow, endsOn: tomorrow }).expect(201)
      expect(later.body.status).toBe('upcoming')
      const running = (await request(app.getHttpServer()).get(api('/offers')).expect(200)).body as { id: string; imageUrl: string }[]
      expect(running.map(item => item.id)).toEqual([created.body.id])
      const picture = await request(app.getHttpServer()).get(running[0]!.imageUrl).expect(200)
      expect(picture.headers['content-type']).toBe('image/png')
      expect(picture.headers['cache-control']).toContain('public')
      await request(app.getHttpServer()).get(api(`/offers/${later.body.id}/image`)).expect(404)

      // Switched off: gone for customers, still listed for staff.
      await manager.patch(api(`/admin/offers/${created.body.id}`)).send({ isActive: false }).expect(200)
      await request(app.getHttpServer()).get(api('/offers')).expect(200).expect(res => expect(res.body).toEqual([]))
      const all = (await operator.get(api('/admin/offers')).expect(200)).body.items as { id: string; status: string }[]
      expect(all.find(item => item.id === created.body.id)?.status).toBe('off')
      const off = (await operator.get(api('/admin/offers?status=off')).expect(200)).body.items as { id: string }[]
      expect(off.map(item => item.id)).toContain(created.body.id)
      const counts = (await operator.get(api('/admin/offers/stats')).expect(200)).body as { total: number; byStatus: Record<string, number> }
      expect(counts.byStatus.off).toBeGreaterThanOrEqual(1)
      expect(counts.byStatus.upcoming).toBeGreaterThanOrEqual(1)
      expect(Object.values(counts.byStatus).reduce((sum, count) => sum + count, 0)).toBe(counts.total)

      await manager.delete(api(`/admin/offers/${later.body.id}`)).expect(204)
      const history = (await manager.get(api(`/admin/audit?entityType=OFFER&entityId=${created.body.id}`)).expect(200)).body.items as { action: string; changes: { field: string; to: unknown }[] }[]
      expect(history.map(entry => entry.action)).toEqual(['OFFER_UPDATED', 'OFFER_UPDATED', 'OFFER_CREATED'])
      expect(history[0]!.changes).toEqual([{ field: 'isActive', from: true, to: false }])
      expect(history[1]!.changes).toEqual([{ field: 'image', from: null, to: 'added' }])
      await manager.delete(api(`/admin/offers/${created.body.id}`)).expect(204)
    })

    it('tells every customer about a running offer when staff ask', async () => {
      const manager = await staff('01912000052', 'MANAGER')
      const { agent } = await signup('01712000060')
      const upcoming = await manager.post(api('/admin/offers')).send({ titleBn: 'পরের সপ্তাহের অফার', startsOn: tomorrow, endsOn: tomorrow }).expect(201)
      const offer = await manager.post(api('/admin/offers')).send({ titleBn: 'ঔষুধে ফ্রি ডেলিভারি', titleEn: 'Free medicine delivery', startsOn: today, endsOn: tomorrow }).expect(201)
      const announced = await manager.post(api(`/admin/offers/${offer.body.id}/notify`)).expect(200)
      expect(announced.body.sent).toBeGreaterThan(0)

      const inbox = (await agent.get(api('/notifications')).expect(200)).body.items as { type: string; title: { bn: string; en: string }; data: { offerId?: string } }[]
      expect(inbox[0]).toMatchObject({ type: 'OFFER', title: { en: "Today's offer: Free medicine delivery" }, data: { offerId: offer.body.id } })
      const [entry] = (await manager.get(api(`/admin/audit?action=OFFER_ANNOUNCED&entityId=${offer.body.id}`)).expect(200)).body.items
      expect(entry).toMatchObject({ meta: { sent: announced.body.sent } })

      await manager.delete(api(`/admin/offers/${offer.body.id}`)).expect(204)
      await manager.delete(api(`/admin/offers/${upcoming.body.id}`)).expect(204)
    })
  })

  describe('home page', () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000', 'hex')
    const pdf = Buffer.from('%PDF-1.4 not a picture', 'latin1')
    const staff = async (mobile: string, role: 'MANAGER' | 'OPERATOR') => {
      const admin = await adminAgent()
      await admin.post(api('/admin/staff')).send({ name: role, mobile, password: 'staffpass1', roleId: ROLE_ID[role] }).expect(201)
      const agent = request.agent(app.getHttpServer())
      await agent.post(api('/admin/auth/login')).send({ mobile, password: 'staffpass1' }).expect(200)
      return agent
    }
    const publicHome = async () => (await request(app.getHttpServer()).get(api('/home')).expect(200)).body

    it('shows what staff set, in their order, to anyone', async () => {
      const manager = await staff('01912000160', 'MANAGER')
      const first = (await manager.post(api('/admin/home/banners')).send({ titleBn: 'প্রথম', target: 'bazar' }).expect(201)).body
      const second = (await manager.post(api('/admin/home/banners')).send({ titleBn: 'দ্বিতীয়', titleEn: 'Second', target: 'offers', ctaBn: 'দেখুন' }).expect(201)).body
      const hidden = (await manager.post(api('/admin/home/banners')).send({ titleBn: 'লুকানো', isActive: false }).expect(201)).body
      const fish = (await manager.post(api('/admin/home/categories')).send({ nameBn: 'মাছ', nameEn: 'Fish', tone: 'blue' }).expect(201)).body
      const more = (await manager.post(api('/admin/home/categories')).send({ nameBn: 'আরও', tone: 'neutral', addsItem: false }).expect(201)).body

      let home = await publicHome()
      expect(home.banners.map((banner: { id: string }) => banner.id)).toEqual([first.id, second.id])
      expect(home.banners[0]).toMatchObject({ title: { bn: 'প্রথম', en: 'প্রথম' }, cta: null, target: 'bazar', imageUrl: null })
      expect(home.banners[1]).toMatchObject({ title: { en: 'Second' }, cta: { bn: 'দেখুন', en: 'দেখুন' }, target: 'offers' })
      expect(home.categories).toMatchObject([{ id: fish.id, tone: 'blue', addsItem: true }, { id: more.id, name: { en: 'আরও' }, addsItem: false }])
      expect(home.serviceImages.bazar).toBe('/images/tile-bazar-400.webp')
      expect(home.sections.categories).toEqual({ heading: { bn: 'কাঁচা বাজার', en: 'Fresh market' }, visible: true })

      // Staff see the hidden one too, and can rearrange; a list that doesn't match is refused.
      const admin = (await manager.get(api('/admin/home')).expect(200)).body
      expect(admin.banners.map((banner: { id: string }) => banner.id)).toEqual([first.id, second.id, hidden.id])
      await manager.put(api('/admin/home/banners/order')).send({ ids: [second.id, first.id] }).expect(400).expect(res => expect(res.body.code).toBe('home.order'))
      await manager.put(api('/admin/home/banners/order')).send({ ids: [second.id, first.id, hidden.id] }).expect(200)
      home = await publicHome()
      expect(home.banners.map((banner: { id: string }) => banner.id)).toEqual([second.id, first.id])

      await manager.patch(api(`/admin/home/banners/${second.id}`)).send({ titleEn: '', isActive: false }).expect(200)
      await manager.delete(api(`/admin/home/categories/${more.id}`)).expect(204)
      home = await publicHome()
      expect(home.banners.map((banner: { id: string }) => banner.id)).toEqual([first.id])
      expect(home.categories.map((category: { id: string }) => category.id)).toEqual([fish.id])
    })

    it('takes pictures, falls back to the built-in one, and checks the file', async () => {
      const manager = await staff('01912000161', 'MANAGER')
      const category = (await manager.post(api('/admin/home/categories')).send({ nameBn: 'মাছ' }).expect(201)).body
      await prisma.homeCategory.update({ where: { id: category.id }, data: { defaultImage: '/images/cat-fish-800.webp' } })
      const shownImage = async () => (await publicHome()).categories.find((row: { id: string }) => row.id === category.id).imageUrl as string

      await manager.put(api(`/admin/home/categories/${category.id}/image`)).attach('file', pdf, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(400).expect(res => expect(res.body.code).toBe('image.invalid'))
      await manager.put(api(`/admin/home/categories/${category.id}/image`)).attach('file', png, { filename: 'a.png', contentType: 'image/png' }).expect(200)
      const url = await shownImage()
      expect(url).toMatch(new RegExp(`^/${API_PREFIX}/home/categories/${category.id}/image\\?v=\\d+$`))
      const picture = await request(app.getHttpServer()).get(url).expect(200)
      expect(picture.headers['content-type']).toBe('image/png')
      expect(picture.headers['cache-control']).toContain('public')

      await manager.delete(api(`/admin/home/categories/${category.id}/image`)).expect(200)
      expect(await shownImage()).toBe('/images/cat-fish-800.webp')

      // The service tiles: an upload, then back to the usual photo.
      await manager.put(api('/admin/home/services/parcel/image')).attach('file', png, { filename: 'p.png', contentType: 'image/png' }).expect(200)
      const parcel = (await publicHome()).serviceImages.parcel as string
      expect(parcel).toMatch(new RegExp(`^/${API_PREFIX}/home/services/parcel/image\\?v=\\d+$`))
      await request(app.getHttpServer()).get(parcel).expect(200)
      await manager.delete(api('/admin/home/services/parcel/image')).expect(200)
      expect((await publicHome()).serviceImages.parcel).toBe('/images/tile-parcel-400.webp')
      await request(app.getHttpServer()).get(api('/home/services/parcel/image')).expect(404)
    })

    it('saves section headings and needs the home permissions, and writes history', async () => {
      const operator = await staff('01912000162', 'OPERATOR')
      const manager = await staff('01912000163', 'MANAGER')
      await operator.get(api('/admin/home')).expect(403)
      await operator.post(api('/admin/home/banners')).send({ titleBn: 'না' }).expect(403)
      await request(app.getHttpServer()).get(api('/admin/home')).expect(401)
      await manager.post(api('/admin/home/banners')).send({ titleBn: ' ' }).expect(400).expect(res => expect(res.body.code).toBe('home.title'))
      await manager.post(api('/admin/home/categories')).send({ nameBn: 'মাছ', tone: 'pink' }).expect(400)

      const sections = {
        categories: { headingBn: 'বাজার', headingEn: 'Market', visible: true },
        services: { headingBn: 'সেবা', headingEn: '', visible: true },
        offers: { headingBn: 'অফার', visible: false },
      }
      await manager.put(api('/admin/home/sections')).send({ ...sections, offers: { ...sections.offers, headingBn: '' } }).expect(400).expect(res => expect(res.body.code).toBe('home.heading'))
      await manager.put(api('/admin/home/sections')).send(sections).expect(200)
      const home = await publicHome()
      expect(home.sections.categories.heading).toEqual({ bn: 'বাজার', en: 'Market' })
      expect(home.sections.services.heading).toEqual({ bn: 'সেবা', en: 'সেবা' })
      expect(home.sections.offers.visible).toBe(false)

      const audit = await prisma.auditLog.findMany({ where: { entityType: 'HOME' } })
      expect(audit.some(entry => entry.action === 'HOME_UPDATED' && entry.entityId === 'home.sections')).toBe(true)
      // Saving the same again writes nothing.
      await manager.put(api('/admin/home/sections')).send(sections).expect(200)
      expect(await prisma.auditLog.count({ where: { entityType: 'HOME' } })).toBe(audit.length)
    })
  })

  describe('system page', () => {
    /** Reads a download as raw bytes. */
    const binary = (res: Stream, done: (error: Error | null, body: Buffer) => void) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => done(null, Buffer.concat(chunks)))
    }
    const apk = Buffer.concat([Buffer.from('504b0304', 'hex'), Buffer.alloc(26), Buffer.from('AndroidManifest.xml classes.dex'), Buffer.alloc(64)])

    it('is only for roles with the system module (at first the Super admin)', async () => {
      const admin = await adminAgent()
      await admin.post(api('/admin/staff')).send({ name: 'Mgr', mobile: '01912000070', password: 'staffpass1', roleId: ROLE_ID.MANAGER }).expect(201)
      const manager = request.agent(app.getHttpServer())
      await manager.post(api('/admin/auth/login')).send({ mobile: '01912000070', password: 'staffpass1' }).expect(200)
      await manager.get(api('/admin/system')).expect(403)
      await manager.get(api('/admin/system/backup')).expect(403)
      await manager.put(api('/admin/system/apk')).attach('file', apk, { filename: 'kingfisher.apk' }).expect(403)
      await manager.delete(api('/admin/system/apk')).expect(403)

      const status = await admin.get(api('/admin/system')).expect(200)
      expect(status.body.database).toMatchObject({ name: expect.stringMatching(/_test$/), size: expect.any(Number), serverVersion: expect.any(String) })
    })

    it('uploads an APK that the public link serves at once, and removes it again', async () => {
      const admin = await adminAgent()
      await admin.put(api('/admin/system/apk')).field('version', '1.0.3').expect(400).expect(res => expect(res.body.code).toBe('apk.required'))
      await admin
        .put(api('/admin/system/apk'))
        .attach('file', Buffer.from('%PDF-1.4 AndroidManifest.xml padding padding'), { filename: 'kingfisher.apk' })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('apk.invalid'))
      await admin.put(api('/admin/system/apk')).field('version', 'v 1 <b>').attach('file', apk, { filename: 'kingfisher.apk' }).expect(400).expect(res => expect(res.body.code).toBe('apk.version'))

      const uploaded = await admin.put(api('/admin/system/apk')).field('version', '1.0.3').attach('file', apk, { filename: 'kingfisher.apk' }).expect(200)
      expect(uploaded.body).toMatchObject({ source: 'uploaded', version: '1.0.3', size: apk.length, uploadedBy: 'Admin', url: `/${API_PREFIX}/app/apk` })
      const download = await request(app.getHttpServer()).get(api('/app/apk')).buffer(true).parse(binary).expect(200)
      expect(download.headers['content-type']).toBe('application/vnd.android.package-archive')
      expect(download.headers['content-disposition']).toContain('kingfisher.apk')
      expect(Buffer.compare(download.body as Buffer, apk)).toBe(0)

      // A second upload replaces the first, and its file is deleted.
      const first = await prisma.setting.findUniqueOrThrow({ where: { key: 'app.apk' } })
      await admin.put(api('/admin/system/apk')).field('version', '1.0.4').attach('file', apk, { filename: 'kingfisher.apk' }).expect(200)
      const history = await prisma.auditLog.findMany({ where: { entityType: 'SYSTEM', action: 'APK_UPLOADED' }, orderBy: { createdAt: 'asc' } })
      expect(history.at(-1)).toMatchObject({ actorName: 'Admin', changes: [{ field: 'version', from: '1.0.3', to: '1.0.4' }] })
      expect(first.value).not.toBe((await prisma.setting.findUniqueOrThrow({ where: { key: 'app.apk' } })).value)

      const removed = await admin.delete(api('/admin/system/apk')).expect(200)
      expect(removed.body?.source ?? 'none').not.toBe('uploaded')
      expect(await prisma.setting.findUnique({ where: { key: 'app.apk' } })).toBeNull()
      expect(await prisma.auditLog.count({ where: { action: 'APK_REMOVED' } })).toBe(1)
      // Back to the bundled public/downloads/kingfisher.apk, or nothing when there is none.
      const after = await request(app.getHttpServer()).get(api('/app/apk')).buffer(true).parse(binary)
      expect(after.status === 404 || Buffer.compare(after.body as Buffer, apk) !== 0).toBe(true)
    })

    it('downloads a full pg_dump backup and records who took it', async () => {
      const admin = await adminAgent()
      const status = await admin.get(api('/admin/system')).expect(200)
      if (status.body.database.backupFormat !== 'dump') {
        await admin.get(api('/admin/system/backup?format=dump')).expect(503).expect(res => expect(res.body.code).toBe('system.pg_dump_missing'))
        return console.warn('No pg_dump as new as the server (PG_DUMP_PATH): skipping the pg_dump backup test')
      }
      const backup = await admin.get(api('/admin/system/backup?format=dump')).buffer(true).parse(binary).expect(200)
      expect(backup.headers['content-disposition']).toMatch(/attachment; filename="kingfisher-backup-\d{4}-\d{2}-\d{2}-\d{4}\.dump"/)
      expect(backup.headers['cache-control']).toBe('no-store')
      expect((backup.body as Buffer).subarray(0, 5).toString('latin1')).toBe('PGDMP')
      const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'SYSTEM_BACKUP_DOWNLOADED' }, orderBy: { createdAt: 'desc' } })
      expect(entry).toMatchObject({ actorName: 'Admin', entityType: 'SYSTEM', meta: { size: (backup.body as Buffer).length, format: 'dump' } })
    })

    it("makes its own .sql backup without pg_dump, which restores into an empty database", async () => {
      const admin = await adminAgent()
      // Rows in many tables, with quotes, Bangla, JSON, arrays and the order number sequence in use.
      const { agent } = await signup('01712000099')
      await agent
        .post(api('/orders/bazar'))
        .send({ address: 'বাসা ১', addressPin: PIN, contactMobile: '01712000099', schedule, items: [{ name: 'চাল', quantity: '5 কেজি' }], note: "Rahim's \\ \"দোকান\"\nline two" })
        .expect(201)

      const backup = await admin.get(api('/admin/system/backup?format=sql')).buffer(true).parse(binary).expect(200)
      expect(backup.headers['content-disposition']).toMatch(/attachment; filename="kingfisher-backup-\d{4}-\d{2}-\d{2}-\d{4}\.sql"/)
      expect(backup.headers['content-type']).toMatch(/^application\/sql/)
      const sql = (backup.body as Buffer).toString('utf8')
      const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'SYSTEM_BACKUP_DOWNLOADED' }, orderBy: { createdAt: 'desc' } })
      expect(entry.meta).toMatchObject({ format: 'sql', size: (backup.body as Buffer).length })

      const source = new URL(process.env.DATABASE_URL!)
      const name = `${decodeURIComponent(source.pathname.slice(1))}_restore`
      const server = new URL(source)
      server.pathname = '/postgres'
      server.search = ''
      const target = new URL(server)
      target.pathname = `/${name}`
      const control = new Client({ connectionString: server.toString() })
      await control.connect()
      try {
        await control.query(`DROP DATABASE IF EXISTS "${name}"`)
        await control.query(`CREATE DATABASE "${name}" ENCODING 'UTF8' TEMPLATE template0`)
        const restored = new Client({ connectionString: target.toString() })
        await restored.connect()
        try {
          await restored.query(sql)
          // Everything the backup holds, counted the same way on both sides (after the backup's own history row).
          const shape = `
            SELECT (SELECT json_object_agg(relname, n) FROM (SELECT relname, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', relname), false, true, '')))[1]::text::int AS n
                      FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace WHERE ns.nspname = 'public' AND c.relkind = 'r') t) AS rows,
                   (SELECT count(*)::int FROM pg_indexes WHERE schemaname = 'public') AS indexes,
                   (SELECT count(*)::int FROM pg_constraint con JOIN pg_namespace ns ON ns.oid = con.connamespace WHERE ns.nspname = 'public') AS constraints,
                   (SELECT string_agg(enumlabel, ',' ORDER BY enumtypid::regtype::text, enumsortorder) FROM pg_enum) AS enums,
                   (SELECT last_value::int FROM pg_sequences WHERE sequencename = 'Order_number_seq') AS "orderNumber"`
          const [before] = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(shape)
          const { rows: [after] } = await restored.query(shape)
          const history = before.rows as Record<string, number>
          expect(after).toEqual({ ...before, rows: { ...history, AuditLog: history.AuditLog - 1 } })
          // The text came back exactly.
          const { rows: notes } = await restored.query(`SELECT note FROM public."Order" WHERE note LIKE 'Rahim%'`)
          expect(notes).toEqual([{ note: "Rahim's \\ \"দোকান\"\nline two" }])
        } finally {
          await restored.end()
        }
      } finally {
        await control.query(`DROP DATABASE IF EXISTS "${name}"`)
        await control.end()
      }
    })
  })

  describe('push notifications', () => {
    const keys ={ p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' }
    const pushedTo = (endpoint: string) => pushes.filter(push => push.endpoint === endpoint)

    it("sends a customer's price to their browser, in their language, opening the order", async () => {
      const { agent } = await signup('01712000070')
      const admin = await adminAgent()
      await agent.get(api('/notifications/push')).expect(200).expect(res => expect(res.body.publicKey).toBe(process.env.VAPID_PUBLIC_KEY))
      await agent.put(api('/notifications/push')).send({ endpoint: 'https://10.0.0.1/push', keys }).expect(400).expect(res => expect(res.body.code).toBe('push.endpoint'))
      await request(app.getHttpServer()).put(api('/notifications/push')).send({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys }).expect(401)

      const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-customer-70'
      await agent.put(api('/notifications/push')).send({ endpoint, keys, lang: 'en' }).expect(204)
      const order = (await agent.post(api('/orders/bazar')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000070', schedule, items: [{ name: 'চাল', quantity: '1' }] }).expect(201)).body as OrderDetail
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: order.items[0]!.id, name: 'চাল', quantity: '1', price: 70 }] }).expect(200)
      const price = await waitFor(() => pushedTo(endpoint)[0])
      expect(price).toMatchObject({
        payload: { title: `Order ${order.code}: price ready`, url: `/orders/${order.id}`, tag: `order-${order.id}`, area: 'customer', lang: 'en' },
        options: { urgency: 'high', TTL: 86_400 },
      })
      expect(price.payload.body).toContain('= Tk 300')

      // The same browser again (a page load in Bangla) updates the one row.
      await agent.put(api('/notifications/push')).send({ endpoint, keys, lang: 'bn' }).expect(204)
      expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(1)
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'CANCELLED' }).expect(200)
      const cancelled = await waitFor(() => pushedTo(endpoint)[1])
      expect(cancelled.payload).toMatchObject({ title: `অর্ডার ${order.code}: বাতিল`, url: `/orders/${order.id}`, lang: 'bn' })

      // Turned off (or logged out): nothing more reaches it.
      await agent.delete(api('/notifications/push')).send({ endpoint }).expect(204)
      expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(0)
    })

    it('moves a shared browser to whoever signs in, and forgets one its push service dropped', async () => {
      const first = await signup('01712000071')
      const second = await signup('01712000072')
      const admin = await adminAgent()
      const endpoint = 'https://web.push.apple.com/e2e-shared-71'
      await first.agent.put(api('/notifications/push')).send({ endpoint, keys }).expect(204)
      await second.agent.put(api('/notifications/push')).send({ endpoint, keys }).expect(204)
      // The same browser can also be a staff member's: that is a separate row.
      await admin.put(api('/admin/notifications/push')).send({ endpoint, keys, lang: 'en' }).expect(204)
      const rows = await prisma.pushSubscription.findMany({ where: { endpoint }, orderBy: { audience: 'asc' } })
      expect(rows.map(row => [row.audience, row.userId, row.basePath])).toEqual([
        ['CUSTOMER', second.body.user.id, ''],
        ['ADMIN', null, '/admin'],
      ])
      // Only the signed-in owner's row goes.
      await first.agent.delete(api('/notifications/push')).send({ endpoint }).expect(204)
      expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(2)
      await admin.delete(api('/admin/notifications/push')).send({ endpoint }).expect(204)

      gone.add(endpoint)
      await admin.post(api('/admin/notifications/broadcast')).send({ titleBn: 'ঘোষণা', titleEn: 'Notice', bodyBn: 'আজ ছুটি', bodyEn: 'Closed today', userIds: [second.body.user.id] }).expect(201)
      await waitFor(async () => (await prisma.pushSubscription.count({ where: { endpoint } })) === 0)
    })

    it('tells staff about new orders on their devices', async () => {
      const admin = await adminAgent()
      const endpoint = 'https://updates.push.services.mozilla.com/wpush/v2/e2e-admin'
      await admin.get(api('/admin/notifications/push')).expect(200).expect(res => expect(res.body.publicKey).toBeTruthy())
      await admin.put(api('/admin/notifications/push')).send({ endpoint, keys, lang: 'en' }).expect(204)
      const { agent } = await signup('01712000073')
      const order = (await agent.post(api('/orders/parcel')).send({ product: 'a', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111', schedule }).expect(201)).body as OrderDetail
      const push = await waitFor(() => pushedTo(endpoint).find(item => item.payload.url === `/admin/orders/${order.id}`))
      expect(push.payload).toMatchObject({ title: `New order ${order.code}`, area: 'admin', tag: `order-${order.id}` })
      await admin.delete(api('/admin/notifications/push')).send({ endpoint }).expect(204)
    })
  })

  describe('push to the app (FCM)', () => {
    const sentTo = (token: string) => fcmMessages.filter(message => message.token === token)

    it('registers a phone and sends it the price as a popup, in the language the app is in', async () => {
      const { agent, body } = await signup('01712000080')
      const admin = await adminAgent()
      const token = 'e2e-fcm-80:APA91b' + 'x'.repeat(120)
      await request(app.getHttpServer()).put(api('/notifications/device')).send({ token, platform: 'android' }).expect(401)
      await agent.put(api('/notifications/device')).send({ token, platform: 'windows' }).expect(400)
      await agent.put(api('/notifications/device')).send({ token, platform: 'android', lang: 'en', appVersion: '1.0.0+1' }).expect(204)
      expect(await prisma.deviceToken.findUniqueOrThrow({ where: { token } })).toMatchObject({ userId: body.user.id, platform: 'ANDROID', lang: 'en', appVersion: '1.0.0+1' })

      const order = (await agent.post(api('/orders/bazar')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000080', schedule, items: [{ name: 'চাল', quantity: '1' }] }).expect(201)).body as OrderDetail
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: order.items[0]!.id, name: 'চাল', quantity: '1', price: 70 }] }).expect(200)
      const price = await waitFor(() => sentTo(token)[0])
      expect(price.notification.title).toBe(`Order ${order.code}: price ready`)
      expect(price.data).toMatchObject({ type: 'ORDER_BILL', orderId: order.id })
      expect(price.android).toMatchObject({ priority: 'HIGH', notification: { channel_id: 'orders', tag: `order-${order.id}` } })

      // The app switched to Bangla: the same token is updated, not added.
      await agent.put(api('/notifications/device')).send({ token, platform: 'android', lang: 'bn' }).expect(204)
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'CANCELLED' }).expect(200)
      expect((await waitFor(() => sentTo(token)[1])).notification.title).toBe(`অর্ডার ${order.code}: বাতিল`)
      expect(await prisma.deviceToken.count({ where: { token } })).toBe(1)
    })

    it('moves a shared phone to whoever signs in, and forgets a phone whose app was uninstalled', async () => {
      const first = await signup('01712000081')
      const second = await signup('01712000082')
      const admin = await adminAgent()
      const token = 'e2e-fcm-shared:APA91b' + 'y'.repeat(120)
      await first.agent.put(api('/notifications/device')).send({ token, platform: 'ios' }).expect(204)
      await second.agent.put(api('/notifications/device')).send({ token, platform: 'ios' }).expect(204)
      expect(await prisma.deviceToken.findMany({ where: { token } })).toEqual([expect.objectContaining({ userId: second.body.user.id, platform: 'IOS' })])
      // Only the owner can remove it.
      await first.agent.delete(api('/notifications/device')).send({ token }).expect(204)
      expect(await prisma.deviceToken.count({ where: { token } })).toBe(1)

      uninstalled.add(token)
      await admin.post(api('/admin/notifications/broadcast')).send({ titleBn: 'ঘোষণা', titleEn: 'Notice', bodyBn: 'আজ ছুটি', bodyEn: 'Closed today', userIds: [second.body.user.id] }).expect(201)
      await waitFor(async () => (await prisma.deviceToken.count({ where: { token } })) === 0)

      const again = 'e2e-fcm-again:APA91b' + 'z'.repeat(120)
      await second.agent.put(api('/notifications/device')).send({ token: again, platform: 'android' }).expect(204)
      await second.agent.delete(api('/notifications/device')).send({ token: again }).expect(204)
      expect(await prisma.deviceToken.count({ where: { token: again } })).toBe(0)
    })
  })

  describe('deleting an account', () => {
    it('waits for running orders, then removes the person and keeps their past orders as sales records', async () => {
      const { agent, body } = await signup('01712000090', 'সাকিব')
      const admin = await adminAgent()
      await agent.put(api('/notifications/device')).send({ token: 'e2e-fcm-90:APA91b' + 'd'.repeat(120), platform: 'android' }).expect(204)
      const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
      const upload = await agent.post(api('/uploads/prescription')).attach('file', png, { filename: 'rx.png', contentType: 'image/png' }).expect(201)
      const medicine = (await agent.post(api('/orders/medicine')).send({ address: 'বাসা ৫, উত্তরা', addressPin: PIN, contactMobile: '01712000090', schedule, prescriptionUploadId: upload.body.id, items: [], note: 'গেটে কল দিন' }).expect(201))
        .body as OrderDetail
      const parcel = (
        await agent.post(api('/orders/parcel')).send({ product: 'বই', pickupAddress: 'মিরপুর', dropoffAddress: 'উত্তরা', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111190', schedule }).expect(201)
      ).body as OrderDetail

      await agent.delete(api('/me')).expect(409).expect(res => expect(res.body.code).toBe('account.active_orders'))
      await agent.post(api(`/orders/${medicine.id}/cancel`)).expect(200)
      const bulk = (
        await agent.post(api('/orders/bazar')).send({ wholesale: true, placeName: 'সাকিব স্টোর', address: 'বাসা ৫, উত্তরা', contactMobile: '01712000090', schedule, items: [{ name: 'চাল', quantity: '20 কেজি' }] }).expect(201)
      ).body as OrderDetail
      expect(bulk.placeName).toBe('সাকিব স্টোর')
      await agent.post(api(`/orders/${bulk.id}/cancel`)).expect(200)
      await admin.patch(api(`/admin/orders/${parcel.id}/status`)).send({ status: 'BOOKED' }).expect(200)
      await agent.delete(api('/me')).expect(409)
      await admin.patch(api(`/admin/orders/${parcel.id}/status`)).send({ status: 'COMPLETED' }).expect(200)
      // The two status notifications are written after the responses; let them land first.
      await waitFor(async () => (await prisma.notification.count({ where: { userId: body.user.id } })) === 2)

      await agent.delete(api('/me')).expect(204)
      // Signed out everywhere: the access token, the refresh token and the socket are all refused.
      await request(app.getHttpServer()).get(api('/auth/me')).set('Authorization', `Bearer ${body.tokens.accessToken}`).expect(401)
      await request(app.getHttpServer()).post(api('/auth/refresh')).send({ refreshToken: body.tokens.refreshToken }).expect(401)
      const socket = io(`${baseUrl}${SOCKET_NAMESPACE}`, { auth: { token: body.tokens.accessToken }, transports: ['websocket'], reconnection: false })
      expect((await new Promise<Error>(resolve => socket.on('connect_error', resolve))).message).toBe('unauthorized')
      socket.close()

      const user = await prisma.user.findUniqueOrThrow({ where: { id: body.user.id } })
      expect(user).toMatchObject({ name: 'Deleted customer', mobile: `deleted-${body.user.id}`, location: '', locationLat: null, points: 0 })
      expect(user.deletedAt).not.toBeNull()
      for (const count of [
        prisma.refreshToken.count({ where: { userId: user.id } }),
        prisma.deviceToken.count({ where: { userId: user.id } }),
        prisma.notification.count({ where: { userId: user.id } }),
        prisma.upload.count({ where: { ownerId: user.id } }),
      ]) {
        expect(await count).toBe(0)
      }
      const orders = await prisma.order.findMany({ where: { userId: user.id }, include: { parcel: true }, orderBy: { number: 'asc' } })
      expect(orders.map(order => [order.status, order.total, order.placeName, order.address, order.contactMobile, order.note])).toEqual([
        ['CANCELLED', medicine.total, null, null, '', null],
        ['COMPLETED', parcel.total, null, null, '', null],
        ['CANCELLED', bulk.total, null, null, '', null],
      ])
      expect(orders[2]!.wholesale).toBe(true)
      expect(orders[1]!.summary).toBe('—')
      expect(orders[1]!.parcel).toMatchObject({ product: 'বই', pickupAddress: '', dropoffAddress: '', pickupLat: null, receiverMobile: '' })

      // Staff see the orders under a deleted account, which they can no longer block or reward.
      const seen = await admin.get(api(`/admin/customers/${user.id}`)).expect(200)
      expect(seen.body).toMatchObject({ name: 'Deleted customer', deleted: true, orderCount: 3 })
      await admin.patch(api(`/admin/customers/${user.id}`)).send({ isBlocked: true }).expect(404)
      const list = await admin.get(api('/admin/customers?limit=100')).expect(200)
      expect(list.body.items.map((item: { id: string }) => item.id)).not.toContain(user.id)
      const history = await admin.get(api(`/admin/audit?entityType=CUSTOMER&entityId=${user.id}`)).expect(200)
      expect(history.body.items[0]).toMatchObject({ action: 'CUSTOMER_DELETED', actor: { type: 'CUSTOMER', id: user.id } })

      // The number is free for a new account.
      await signup('01712000090')
    })
  })

  describe('admin', () => {
    it('keeps admin routes away from customers and enforces roles', async () => {
      const { agent } = await signup('01712000020')
      await agent.get(api('/admin/orders')).expect(401)
      const admin = await adminAgent()
      await admin.post(api('/admin/staff')).send({ name: 'Op', mobile: '01912000020', password: 'operator1', roleId: ROLE_ID.OPERATOR }).expect(201)
      const operator = request.agent(app.getHttpServer())
      await operator.post(api('/admin/auth/login')).send({ mobile: '01912000020', password: 'operator1' }).expect(200)
      await operator.get(api('/admin/orders')).expect(200)
      await operator.put(api('/admin/catalog/pricing')).send(DEFAULT_PRICING).expect(403)
      await operator.get(api('/admin/staff')).expect(403)
    })

    it('moves orders through allowed statuses only, records the timeline and notifies the customer', async () => {
      const { agent } = await signup('01712000021')
      const admin = await adminAgent()
      const order = (await agent.post(api('/orders/parcel')).send({ product: 'a', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111', schedule })).body as OrderDetail
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'COMPLETED' }).expect(400)
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'BOOKED', note: 'রাইডার আসছে' }).expect(200)
      const done = await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'COMPLETED' }).expect(200)
      expect(done.body.events.map((event: { to: string }) => event.to)).toEqual(['PENDING', 'BOOKED', 'COMPLETED'])
      await new Promise(resolve => setTimeout(resolve, 200))
      const inbox = await agent.get(api('/notifications')).expect(200)
      expect(inbox.body.items.map((item: { type: string }) => item.type)).toEqual(['ORDER_STATUS', 'ORDER_STATUS'])
      expect(inbox.body.items[1].body.bn).toContain('রাইডার আসছে')
      await agent.get(api('/notifications/unread-count')).expect(200).expect(res => expect(res.body.count).toBe(2))
    })

    it('prices a quote on top of the fees the order was placed with', async () => {
      const { agent } = await signup('01712000022')
      const admin = await adminAgent()
      const order = (await agent.post(api('/orders/bazar')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000022', schedule, items: [{ name: 'a', quantity: '1' }] })).body as OrderDetail
      await admin.put(api('/admin/catalog/pricing')).send({ ...DEFAULT_PRICING, bazarShoppingFee: 999 }).expect(200)
      const quoted = await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: order.items[0]!.id, name: 'a', quantity: '1', price: 300 }] }).expect(200)
      expect(quoted.body).toMatchObject({ itemsTotal: 300, serviceFee: 150, total: 530, status: 'QUOTED' })
      await admin.put(api('/admin/catalog/pricing')).send(DEFAULT_PRICING).expect(200)
    })

    it('has staff price a bazar order, the customer confirm it, and then locks the price', async () => {
      const { agent } = await signup('01712000025')
      const admin = await adminAgent()
      const order = (
        await agent
          .post(api('/orders/bazar'))
          .send({ address: 'x', addressPin: PIN, contactMobile: '01712000025', schedule, items: [{ name: 'চাল', quantity: '5 কেজি' }, { name: 'আলু', quantity: '2 কেজি', variety: 'দেশি' }] })
          .expect(201)
      ).body as OrderDetail
      const [rice, potatoes] = order.items

      // Only a quote moves it on: staff can't book it, and the customer has nothing to confirm yet.
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'BOOKED' }).expect(400).expect(res => expect(res.body.code).toBe('order.bad_transition'))
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 230, quoteVersion: 0 }).expect(400).expect(res => expect(res.body.code).toBe('order.bad_transition'))
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: rice!.id, name: 'চাল', quantity: '5 কেজি' }] }).expect(400).expect(res => expect(res.body.code).toBe('quote.items'))

      // Potatoes are out, fish is in.
      const quoted = await admin
        .put(api(`/admin/orders/${order.id}/quote`))
        .send({ items: [{ id: rice!.id, name: 'চাল', quantity: '5 কেজি', price: 350 }, { name: 'রুই মাছ', quantity: '1 কেজি', price: 100 }], note: 'দেশি আলু পাওয়া যায়নি' })
        .expect(200)
      expect(quoted.body).toMatchObject({ status: 'QUOTED', itemsTotal: 450, total: 680, quoteVersion: 1 })
      expect(quoted.body.items.map((item: { name: string; price: number }) => [item.name, item.price])).toEqual([
        ['চাল', 350],
        ['রুই মাছ', 100],
      ])
      expect(await prisma.orderItem.findUnique({ where: { id: potatoes!.id } })).toBeNull()
      const seen = (await agent.get(api(`/orders/${order.id}`)).expect(200)).body as OrderDetail
      expect(seen).toMatchObject({ canConfirm: true, canCancel: true })
      expect(seen.events.at(-1)).toMatchObject({ to: 'QUOTED', note: 'দেশি আলু পাওয়া যায়নি' })

      // A new price before the customer decides: confirming the old one is refused.
      await admin
        .put(api(`/admin/orders/${order.id}/quote`))
        .send({ items: [{ id: rice!.id, name: 'চাল', quantity: '5 কেজি', price: 360 }, { id: quoted.body.items[1].id, name: 'রুই মাছ', quantity: '1 কেজি', price: 100 }], note: 'চালের দাম বেড়েছে' })
        .expect(200)
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 680, quoteVersion: 1 }).expect(409).expect(res => expect(res.body.code).toBe('order.quote_changed'))
      const confirmed = await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 690, quoteVersion: 2 }).expect(200)
      expect(confirmed.body).toMatchObject({ status: 'BOOKED', total: 690, canConfirm: false, canCancel: false })

      // Locked: no more quotes, and the customer can't cancel a booked order.
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: rice!.id, name: 'চাল', quantity: '5 কেজি', price: 1 }] }).expect(400).expect(res => expect(res.body.code).toBe('order.bill_locked'))
      await agent.post(api(`/orders/${order.id}/cancel`)).expect(400)
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'IN_PROGRESS' }).expect(200)

      await new Promise(resolve => setTimeout(resolve, 200))
      const inbox = (await agent.get(api('/notifications')).expect(200)).body.items as { type: string; title: { en: string }; body: { bn: string }; data: { status?: string } }[]
      expect(inbox.map(item => item.title.en)).toEqual([`Order ${order.code}: In progress`, `Order ${order.code}: new price`, `Order ${order.code}: price ready`])
      // The new price says how the total moved, the whole bill, and keeps the staff note.
      expect(inbox[1]!.body.bn).toBe('মোট বিল 680 থেকে 690 টাকা হয়েছে। বাজার 460 + মজুরী 150 + ডেলিভারী 80 = মোট 690 টাকা। চালের দাম বেড়েছে। দেখে কনফার্ম বা বাতিল করুন।')
      expect(inbox[2]!.body.bn).toContain('দেশি আলু পাওয়া যায়নি')
      const staffInbox = (await admin.get(api('/admin/notifications')).expect(200)).body.items as { title: { en: string } }[]
      expect(staffInbox.map(item => item.title.en)).toContain(`Order ${order.code} confirmed`)
    })

    it('lets staff add a prescription order\'s lines, and the customer cancel the quote', async () => {
      const { agent } = await signup('01712000026')
      const admin = await adminAgent()
      const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000', 'hex')
      const upload = await agent.post(api('/uploads/prescription')).attach('file', png, { filename: 'rx.png', contentType: 'image/png' }).expect(201)
      const order = (await agent.post(api('/orders/medicine')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000026', schedule, prescriptionUploadId: upload.body.id, items: [] }).expect(201)).body as OrderDetail
      expect(order).toMatchObject({ items: [], total: 60 })

      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: 'not-a-line', name: 'Napa', quantity: '1', price: 12 }] }).expect(400)
      const quoted = await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ name: 'Napa', quantity: '1 পাতা', price: 12 }, { name: 'Seclo', quantity: '1 পাতা', price: 88 }] }).expect(200)
      expect(quoted.body).toMatchObject({ status: 'QUOTED', itemsTotal: 100, total: 160 })

      const cancelled = await agent.post(api(`/orders/${order.id}/cancel`)).expect(200)
      expect(cancelled.body).toMatchObject({ status: 'CANCELLED', canConfirm: false })
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 160, quoteVersion: 1 }).expect(400).expect(res => expect(res.body.code).toBe('order.bad_transition'))

      // Parcel keeps its Catalog price: there is nothing to quote.
      const parcel = (await agent.post(api('/orders/parcel')).send({ product: 'a', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111', schedule }).expect(201)).body as OrderDetail
      await admin.put(api(`/admin/orders/${parcel.id}/quote`)).send({ items: [{ name: 'x', quantity: '1', price: 1 }] }).expect(400)
    })

    it('has staff price a shifting order\'s vehicle by distance, and the customer confirm it', async () => {
      const { agent } = await signup('01712000028')
      const admin = await adminAgent()
      const vehicle = await prisma.vehicle.findFirstOrThrow({ where: { isActive: true } })
      const placeShifting = async () =>
        (
          await agent
            .post(api('/orders/shifting'))
            .send({ loadingArea: 'মিরপুর ১০', unloadingArea: 'উত্তরা', loadingPin: PIN, unloadingPin: PIN, schedule, vehicleId: vehicle.id, labourers: 1, loadingFloor: 1, unloadingFloor: 1 })
            .expect(201)
        ).body as OrderDetail
      const order = await placeShifting()
      expect(order).toMatchObject({ itemsTotal: 0, serviceFee: 220, total: 220, quoteVersion: 0, canConfirm: false })

      // Only a quote moves it on, and only through its own endpoint.
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'BOOKED' }).expect(400).expect(res => expect(res.body.code).toBe('order.bad_transition'))
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ name: 'x', quantity: '1', price: 1 }] }).expect(400).expect(res => expect(res.body.code).toBe('validation'))
      await admin.put(api(`/admin/orders/${order.id}/shifting-quote`)).send({}).expect(400).expect(res => expect(res.body.code).toBe('quote.vehicle'))
      const bazar = (await agent.post(api('/orders/bazar')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000028', schedule, items: [{ name: 'a', quantity: '1' }] }).expect(201)).body as OrderDetail
      await admin.put(api(`/admin/orders/${bazar.id}/shifting-quote`)).send({ vehicleRate: 1500 }).expect(400).expect(res => expect(res.body.code).toBe('validation'))

      // A long way: the rent goes up from the starting rate. Labour and floors stay as placed.
      const quoted = await admin.put(api(`/admin/orders/${order.id}/shifting-quote`)).send({ vehicleRate: 1500, note: 'মিরপুর থেকে উত্তরা ১৪ কিমি' }).expect(200)
      expect(quoted.body).toMatchObject({ status: 'QUOTED', itemsTotal: 1500, serviceFee: 220, total: 1720, quoteVersion: 1, shifting: { vehicleRate: 1500 } })
      const [bill] = await prisma.auditLog.findMany({ where: { entityId: order.id, action: 'ORDER_BILL_UPDATED' } })
      expect(bill!.changes).toEqual([
        { field: 'vehicleRate', from: null, to: 1500 },
        { field: 'total', from: 220, to: 1720 },
      ])
      const [priceReady] = await waitFor(async () => {
        const items = (await agent.get(api('/notifications')).expect(200)).body.items as { body: { bn: string; en: string } }[]
        return items.length ? items : null
      })
      expect(priceReady!.body.bn).toBe('গাড়ী ভাড়া 1500 + লেবার ও ফ্লোর 220 = মোট 1720 টাকা। মিরপুর থেকে উত্তরা ১৪ কিমি। দেখে কনফার্ম বা বাতিল করুন।')
      expect(priceReady!.body.en).toContain('Vehicle Tk 1500 + labour and floors Tk 220 = Tk 1720')

      // A new rent before the customer decides: only the latest can be confirmed.
      await admin.put(api(`/admin/orders/${order.id}/shifting-quote`)).send({ vehicleRate: 1400 }).expect(200)
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 1720, quoteVersion: 1 }).expect(409).expect(res => expect(res.body.code).toBe('order.quote_changed'))
      const confirmed = await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 1620, quoteVersion: 2 }).expect(200)
      expect(confirmed.body).toMatchObject({ status: 'BOOKED', total: 1620, shifting: { vehicleRate: 1400 }, canConfirm: false })
      await admin.put(api(`/admin/orders/${order.id}/shifting-quote`)).send({ vehicleRate: 1 }).expect(400).expect(res => expect(res.body.code).toBe('order.bill_locked'))

      // The customer can also say no to the rent.
      const other = await placeShifting()
      await admin.put(api(`/admin/orders/${other.id}/shifting-quote`)).send({ vehicleRate: 2000 }).expect(200)
      const cancelled = await agent.post(api(`/orders/${other.id}/cancel`)).expect(200)
      expect(cancelled.body).toMatchObject({ status: 'CANCELLED', canConfirm: false })
    })

    it('lets staff change the charges in a quote, and the customer confirm only the quote they saw', async () => {
      const { agent } = await signup('01712000027')
      const admin = await adminAgent()
      const order = (await agent.post(api('/orders/bazar')).send({ address: 'দূরের ঠিকানা', addressPin: PIN, contactMobile: '01712000027', schedule, items: [{ name: 'চাল', quantity: '5 কেজি' }] }).expect(201)).body as OrderDetail
      expect(order).toMatchObject({ serviceFee: 150, deliveryFee: 80, total: 230, quoteVersion: 0 })
      const line = { id: order.items[0]!.id, name: 'চাল', quantity: '5 কেজি' }

      // A far address: the delivery charge goes up in the quote.
      const quoted = await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ ...line, price: 300 }], deliveryFee: 120, note: 'দূরত্ব বেশি' }).expect(200)
      expect(quoted.body).toMatchObject({ itemsTotal: 300, serviceFee: 150, deliveryFee: 120, total: 570, quoteVersion: 1 })
      const [bill] = await prisma.auditLog.findMany({ where: { entityId: order.id, action: 'ORDER_BILL_UPDATED' } })
      expect(bill!.changes).toEqual(
        expect.arrayContaining([
          { field: 'deliveryFee', from: 80, to: 120 },
          { field: 'total', from: 230, to: 570 },
        ]),
      )
      const [priceReady] = await waitFor(async () => {
        const items = (await agent.get(api('/notifications')).expect(200)).body.items as { body: { bn: string; en: string } }[]
        return items.length ? items : null
      })
      expect(priceReady!.body.bn).toContain('ডেলিভারী খরচ 80 → 120 টাকা')
      expect(priceReady!.body.en).toContain('Bazar Tk 300 + shopping fee Tk 150 + delivery Tk 120 = Tk 570')

      // A new quote with the same total but a different bill: the customer must see it before confirming.
      const requoted = await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ ...line, price: 340 }], deliveryFee: 80 }).expect(200)
      expect(requoted.body).toMatchObject({ itemsTotal: 340, deliveryFee: 80, total: 570, quoteVersion: 2 })
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 570, quoteVersion: 1 }).expect(409).expect(res => expect(res.body.code).toBe('order.quote_changed'))
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 570, quoteVersion: 2 }).expect(200)

      // Medicine has no shopping fee; its delivery can be waived.
      const medicine = (await agent.post(api('/orders/medicine')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000027', schedule, items: [{ name: 'Napa', quantity: '1', company: 'Beximco', category: 'জ্বর' }] }).expect(201)).body as OrderDetail
      const napa = { id: medicine.items[0]!.id, name: 'Napa', quantity: '1', price: 12 }
      await admin.put(api(`/admin/orders/${medicine.id}/quote`)).send({ items: [napa], serviceFee: 50 }).expect(400).expect(res => expect(res.body.code).toBe('quote.fees'))
      await admin.put(api(`/admin/orders/${medicine.id}/quote`)).send({ items: [napa], deliveryFee: -1 }).expect(400).expect(res => expect(res.body.code).toBe('quote.fees'))
      const free = await admin.put(api(`/admin/orders/${medicine.id}/quote`)).send({ items: [napa], deliveryFee: 0 }).expect(200)
      expect(free.body).toMatchObject({ serviceFee: 0, deliveryFee: 0, total: 12 })
    })

    it('pushes new orders to admins in real time', async () => {
      const admin = await adminAgent()
      const login = await admin.post(api('/admin/auth/login')).send(ADMIN).expect(200)
      const socket: Socket = io(`${baseUrl}${SOCKET_NAMESPACE}`, { auth: { audience: 'admin', token: login.body.tokens.accessToken }, transports: ['websocket'] })
      await new Promise<void>((resolve, reject) => {
        socket.on('connect', () => resolve())
        socket.on('connect_error', reject)
      })
      const received = new Promise<{ code: string }>(resolve => socket.once(SOCKET_EVENTS.orderNew, resolve))
      const { agent } = await signup('01712000023')
      const order = (await agent.post(api('/orders/parcel')).send({ product: 'a', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111', schedule })).body as OrderDetail
      await expect(received).resolves.toMatchObject({ code: order.code })
      socket.close()
    })

    it('refuses unauthenticated sockets at the handshake', async () => {
      const socket = io(`${baseUrl}${SOCKET_NAMESPACE}`, { transports: ['websocket'], reconnection: false })
      const error = await new Promise<Error>(resolve => socket.on('connect_error', resolve))
      expect(error.message).toBe('unauthorized')
      socket.close()
    })

    it('blocks a customer immediately', async () => {
      const { agent, body } = await signup('01712000024')
      const admin = await adminAgent()
      await admin.patch(api(`/admin/customers/${body.user.id}`)).send({ isBlocked: true }).expect(200)
      await agent.get(api('/orders')).expect(403).expect(res => expect(res.body.code).toBe('auth.blocked'))
      await request(app.getHttpServer()).post(api('/auth/login')).send({ mobile: '01712000024', password: 'secret12' }).expect(403)
    })

    it('summarises the dashboard in Bangladesh days, counting only confirmed bills as revenue', async () => {
      const admin = await adminAgent()
      const today = isoDateInBd()
      const dashboard = await admin.get(api('/admin/dashboard?days=7')).expect(200)
      expect(dashboard.body.series).toHaveLength(7)
      expect(dashboard.body.series.at(-1).date).toBe(today)
      expect(dashboard.body).toMatchObject({ to: today, bucket: 'day' })
      expect(dashboard.body.live.todayOrders).toBeGreaterThan(0)

      // Every order in these tests was placed today.
      const confirmed = await prisma.order.aggregate({ where: { status: { in: ['BOOKED', 'IN_PROGRESS', 'COMPLETED'] } }, _sum: { total: true }, _count: { _all: true } })
      const placed = await prisma.order.count()
      expect(dashboard.body.current.orders).toBe(placed)
      expect(dashboard.body.current.revenue).toBe(confirmed._sum.total ?? 0)
      expect(dashboard.body.live.todayRevenue).toBe(confirmed._sum.total ?? 0)
      expect(dashboard.body.series.at(-1).revenue).toBe(confirmed._sum.total ?? 0)

      const stats = await admin.get(api(`/admin/orders/stats?from=${today}&to=${today}`)).expect(200)
      expect(stats.body).toMatchObject({ orders: placed, revenue: confirmed._sum.total ?? 0 })
      expect(stats.body.byStatus.PENDING).toBe(await prisma.order.count({ where: { status: 'PENDING' } }))

      // A reversed range, or one ending in the future, is refused with a message.
      await admin.get(api(`/admin/dashboard?from=${today}&to=2000-01-01`)).expect(400).expect(res => expect(res.body.code).toBe('range.invalid'))
      await admin.get(api('/admin/dashboard?to=2999-01-01')).expect(400)
      // Longer periods are charted by the week.
      const year = await admin.get(api('/admin/dashboard?days=200')).expect(200)
      expect(year.body.bucket).toBe('week')
      expect(year.body.series.at(-1).revenue).toBe(confirmed._sum.total ?? 0)
    })

    it('pages the admin lists by number, with the total the filters match', async () => {
      const admin = await adminAgent()
      const total = await prisma.order.count()
      const first = await admin.get(api('/admin/orders?limit=2')).expect(200)
      expect(first.body).toMatchObject({ page: 1, limit: 2, total, pageCount: Math.ceil(total / 2) })
      expect(first.body.items).toHaveLength(2)
      const second = await admin.get(api('/admin/orders?limit=2&page=2')).expect(200)
      expect(second.body.items).toHaveLength(Math.min(2, total - 2))
      // No order shows on two pages.
      const ids = [...first.body.items, ...second.body.items].map((order: { id: string }) => order.id)
      expect(new Set(ids).size).toBe(ids.length)
      // Past the last page the list is empty, but still says how many there are.
      await admin.get(api('/admin/orders?page=999')).expect(200).expect(res => expect(res.body).toMatchObject({ items: [], total }))
      await admin.get(api('/admin/orders?page=0')).expect(400)

      const byTotal = (await admin.get(api('/admin/orders?sort=total_desc&limit=100')).expect(200)).body.items as { total: number }[]
      expect(byTotal.map(order => order.total)).toEqual([...byTotal.map(order => order.total)].sort((a, b) => b - a))

      // Deleted accounts stay in the table for their orders but not in the customer list.
      const customers = await admin.get(api('/admin/customers?limit=1&ordered=true')).expect(200)
      expect(customers.body.total).toBe(await prisma.user.count({ where: { deletedAt: null, orders: { some: {} } } }))
      const customerStats = await admin.get(api('/admin/customers/stats')).expect(200)
      expect(customerStats.body).toMatchObject({ total: await prisma.user.count({ where: { deletedAt: null } }), blocked: await prisma.user.count({ where: { deletedAt: null, isBlocked: true } }) })
      expect(customerStats.body.ordered + customerStats.body.neverOrdered).toBe(customerStats.body.total)

      const staff = await admin.get(api(`/admin/staff?roleId=${ROLE_ID.SUPER_ADMIN}`)).expect(200)
      expect(staff.body.items.every((item: { role: { isSystem: boolean } }) => item.role.isSystem)).toBe(true)
      const staffStats = await admin.get(api('/admin/staff/stats')).expect(200)
      expect(staffStats.body.total).toBe(await prisma.admin.count())

      const inbox = await admin.get(api('/admin/notifications?limit=1')).expect(200)
      const inboxStats = await admin.get(api('/admin/notifications/stats')).expect(200)
      expect(inbox.body.total).toBe(inboxStats.body.total)
    })

    it('shows what each staff member did to orders to managers only', async () => {
      const admin = await adminAgent()
      const activity = await admin.get(api('/admin/dashboard/staff?days=7')).expect(200)
      expect(activity.body.rows.find((row: { name: string }) => row.name === 'Admin')?.statusChanges).toBeGreaterThan(0)
      await admin.post(api('/admin/staff')).send({ name: 'Op2', mobile: '01912000029', password: 'operator1', roleId: ROLE_ID.OPERATOR }).expect(201)
      const operator = request.agent(app.getHttpServer())
      await operator.post(api('/admin/auth/login')).send({ mobile: '01912000029', password: 'operator1' }).expect(200)
      await operator.get(api('/admin/dashboard')).expect(200)
      await operator.get(api('/admin/dashboard/staff')).expect(403)
    })
  })

  describe('history log', () => {
    const staffAgent = async ({ role, ...body }: { name: string; mobile: string; password: string; role: 'MANAGER' | 'OPERATOR' }) => {
      const admin = await adminAgent()
      const created = await admin.post(api('/admin/staff')).send({ ...body, roleId: ROLE_ID[role] }).expect(201)
      const agent = request.agent(app.getHttpServer())
      await agent.post(api('/admin/auth/login')).send({ mobile: body.mobile, password: body.password }).expect(200)
      return { agent, id: created.body.id as string }
    }

    it('records who changed the prices, with only the values that changed', async () => {
      const manager = await staffAgent({ name: 'Mina', mobile: '01912000030', password: 'manager1', role: 'MANAGER' })
      await manager.agent.put(api('/admin/catalog/pricing')).send({ ...DEFAULT_PRICING, bazarShoppingFee: 999 }).expect(200)
      await manager.agent.put(api('/admin/catalog/pricing')).send(DEFAULT_PRICING).expect(200)
      await manager.agent.put(api('/admin/catalog/pricing')).send(DEFAULT_PRICING).expect(200)

      const log = await manager.agent.get(api(`/admin/audit?entityType=PRICING&adminId=${manager.id}`)).expect(200)
      // Newest first; saving unchanged prices adds nothing.
      expect(log.body.items).toHaveLength(2)
      expect(log.body.items[1]).toMatchObject({
        action: 'PRICING_UPDATED',
        actor: { type: 'ADMIN', id: manager.id, name: 'Mina', role: ROLE_NAME.MANAGER },
        entity: { type: 'PRICING' },
        changes: [{ field: 'bazarShoppingFee', from: 150, to: 999 }],
      })
      expect(log.body.items[0].changes).toEqual([{ field: 'bazarShoppingFee', from: 999, to: 150 }])
    })

    it('lets managers set the delivery hours, which inform but never restrict the order time', async () => {
      const manager = await staffAgent({ name: 'Nila', mobile: '01912000032', password: 'manager1', role: 'MANAGER' })
      const operator = await staffAgent({ name: 'Sumon', mobile: '01912000033', password: 'operator1', role: 'OPERATOR' })
      const hours = { ...DEFAULT_DELIVERY_HOURS, parcel: [{ from: '10:00', to: '18:00' }] }
      await operator.agent.put(api('/admin/catalog/delivery-hours')).send(hours).expect(403)
      await manager.agent
        .put(api('/admin/catalog/delivery-hours'))
        .send({ ...hours, bazar: [{ from: '08:00', to: '12:00' }, { from: '11:00', to: '13:00' }] })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('hours.invalid'))
      await manager.agent.put(api('/admin/catalog/delivery-hours')).send(hours).expect(200)

      const catalog = await request(app.getHttpServer()).get(api('/catalog')).expect(200)
      expect(catalog.body.deliveryHours).toEqual(hours)
      const { agent } = await signup('01712000040')
      const parcel = { product: 'ব্যাগ', pickupAddress: 'A', dropoffAddress: 'B', pickupPin: PIN, dropoffPin: PIN, receiverMobile: '01711111111' }
      await agent.post(api('/orders/parcel')).send({ ...parcel, schedule: { ...schedule, time: '09:00' } }).expect(201)
      await agent.post(api('/orders/parcel')).send({ ...parcel, schedule: { ...schedule, time: '18:00' } }).expect(201)

      const log = await manager.agent.get(api(`/admin/audit?entityType=DELIVERY_HOURS&adminId=${manager.id}`)).expect(200)
      expect(log.body.items).toHaveLength(1)
      expect(log.body.items[0]).toMatchObject({ action: 'DELIVERY_HOURS_UPDATED', changes: [{ field: 'parcelHours', from: '', to: '10:00-18:00' }] })
      await manager.agent.put(api('/admin/catalog/delivery-hours')).send(DEFAULT_DELIVERY_HOURS).expect(200)
    })

    it("keeps an order's whole history, which operators can read but not the full log", async () => {
      const { agent } = await signup('01712000030', 'হাসান')
      const admin = await adminAgent()
      const order = (await agent.post(api('/orders/bazar')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000030', schedule, items: [{ name: 'চাল', quantity: '5 কেজি' }] }).expect(201))
        .body as OrderDetail
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: order.items[0]!.id, name: 'চাল', quantity: '5 কেজি', price: 400 }], note: 'দোকানের রসিদ' }).expect(200)
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 630, quoteVersion: 1 }).expect(200)

      const operator = await staffAgent({ name: 'Rafi', mobile: '01912000031', password: 'operator1', role: 'OPERATOR' })
      const history = (await operator.agent.get(api(`/admin/orders/${order.id}/history`)).expect(200)).body as { action: string; changes: { field: string }[] }[]
      expect(history.map(entry => entry.action).sort()).toEqual(['ORDER_BILL_UPDATED', 'ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_STATUS_CHANGED'])
      // No total yet when it was placed: staff price it.
      expect(history[0]).toMatchObject({ action: 'ORDER_CREATED', actor: { type: 'CUSTOMER', name: 'হাসান' }, entity: { type: 'ORDER', id: order.id, label: order.code }, meta: { service: 'bazar' } })
      expect(history.find(entry => entry.action === 'ORDER_BILL_UPDATED')).toMatchObject({
        actor: { type: 'ADMIN', role: ROLE_NAME.SUPER_ADMIN },
        changes: [
          { field: 'item.price', label: 'চাল', from: null, to: 400 },
          { field: 'total', from: 230, to: 630 },
        ],
        note: 'দোকানের রসিদ',
      })
      const statusChanges = history.filter(entry => entry.action === 'ORDER_STATUS_CHANGED')
      expect(statusChanges).toEqual([
        expect.objectContaining({ actor: expect.objectContaining({ type: 'ADMIN' }), changes: [{ field: 'status', from: 'PENDING', to: 'QUOTED' }], note: 'দোকানের রসিদ' }),
        expect.objectContaining({ actor: expect.objectContaining({ type: 'CUSTOMER', name: 'হাসান' }), changes: [{ field: 'status', from: 'QUOTED', to: 'BOOKED' }] }),
      ])
      await operator.agent.get(api('/admin/audit')).expect(403)
    })

    it('logs staff sign-ins and failed attempts, never the password typed', async () => {
      await request(app.getHttpServer()).post(api('/admin/auth/login')).send({ mobile: ADMIN.mobile, password: 'wrong-secret-42' }).expect(401)
      await request(app.getHttpServer()).post(api('/admin/auth/login')).send({ mobile: '01799999999', password: 'whatever1' }).expect(401)
      const admin = await adminAgent()

      const failed = (await admin.get(api('/admin/audit?action=ADMIN_SIGN_IN_FAILED')).expect(200)).body.items
      expect(failed.map((entry: { meta: { reason: string } }) => entry.meta.reason)).toEqual(['unknown_mobile', 'wrong_password'])
      expect(failed[1]).toMatchObject({ actor: { type: 'ADMIN', id: null, name: ADMIN.mobile }, entity: { type: 'STAFF', label: 'Admin' } })
      expect(JSON.stringify(failed)).not.toContain('wrong-secret-42')
      const [signedIn] = (await admin.get(api('/admin/audit?action=ADMIN_SIGNED_IN&limit=1')).expect(200)).body.items
      expect(signedIn).toMatchObject({ actor: { name: 'Admin', role: ROLE_NAME.SUPER_ADMIN }, entity: { type: 'STAFF', label: 'Admin' } })
    })

    it("shows a customer's own actions and what staff did to the account", async () => {
      const { agent, body } = await signup('01712000032', 'সুমি')
      await agent.put(api('/me/location')).send({ address: 'বনানী, ঢাকা', ...PIN }).expect(200)
      const admin = await adminAgent()
      await admin.patch(api(`/admin/customers/${body.user.id}`)).send({ points: 40 }).expect(200)
      await admin.patch(api(`/admin/customers/${body.user.id}`)).send({ isBlocked: true }).expect(200)

      const log = (await admin.get(api(`/admin/audit?customerId=${body.user.id}`)).expect(200)).body.items
      expect(log.map((entry: { action: string }) => entry.action)).toEqual(['CUSTOMER_BLOCKED', 'CUSTOMER_POINTS_CHANGED', 'CUSTOMER_LOCATION_UPDATED', 'CUSTOMER_SIGNED_UP'])
      expect(log[1].changes).toEqual([{ field: 'points', from: 0, to: 40 }])
      expect(log[2].changes).toEqual([{ field: 'location', from: 'উত্তরা, ঢাকা', to: 'বনানী, ঢাকা' }])
    })
  })
  describe('roles and permissions', () => {
    const signIn = async (mobile: string, password = 'staffpass1') => {
      const agent = request.agent(app.getHttpServer())
      await agent.post(api('/admin/auth/login')).send({ mobile, password }).expect(200)
      return agent
    }

    it('lets a role made in the panel do exactly what it grants, and applies a change at once', async () => {
      const admin = await adminAgent()
      const refused = await admin.post(api('/admin/roles')).send({ nameBn: 'দাম ডেস্ক', nameEn: 'Price desk', permissions: ['orders.send_price', 'nonsense.x'] }).expect(400)
      expect(refused.body.code).toBe('field.invalid')
      const role = (await admin.post(api('/admin/roles')).send({ nameBn: 'দাম ডেস্ক', nameEn: 'Price desk', permissions: ['orders.send_price'] }).expect(201)).body
      // Any action brings its module's view along.
      expect(role.permissions).toEqual(['orders.view', 'orders.send_price'])
      await admin.post(api('/admin/staff')).send({ name: 'Desk', mobile: '01912000060', password: 'staffpass1', roleId: role.id }).expect(201)
      const desk = await signIn('01912000060')
      expect((await desk.get(api('/admin/auth/me')).expect(200)).body).toMatchObject({ role: { name: { en: 'Price desk' }, isSystem: false }, permissions: ['orders.view', 'orders.send_price'] })

      const { agent, body: customer } = await signup('01712000088')
      const order = (await agent.post(api('/orders/bazar')).send({ address: 'x', addressPin: PIN, contactMobile: '01712000088', schedule, items: [{ name: 'a', quantity: '1' }] })).body as OrderDetail
      await desk.get(api('/admin/orders')).expect(200)
      await desk.get(api(`/admin/orders/${order.id}/history`)).expect(200)
      await desk.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: order.items[0]!.id, name: 'a', quantity: '1', price: 100 }] }).expect(200)
      await desk.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'CANCELLED' }).expect(403)
      await desk.put(api('/admin/catalog/pricing')).send(DEFAULT_PRICING).expect(403)
      await desk.get(api('/admin/offers')).expect(403)
      await desk.get(api('/admin/dashboard')).expect(403)
      await desk.get(api('/admin/customers')).expect(403)
      await desk.get(api('/admin/notifications')).expect(403)
      await desk.post(api('/admin/roles')).send({ nameBn: 'ক', nameEn: 'K', permissions: [] }).expect(403).expect(res => expect(res.body.code).toBe('forbidden'))

      // The next request already has the new permission: no sign-out needed.
      await admin.patch(api(`/admin/roles/${role.id}`)).send({ permissions: ['orders.send_price', 'orders.update_status'] }).expect(200)
      await desk.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'CANCELLED' }).expect(200)

      const [entry] = (await admin.get(api(`/admin/audit?entityType=ROLE&entityId=${role.id}&action=ROLE_UPDATED`)).expect(200)).body.items
      expect(entry.changes).toEqual([{ field: 'permission.added', from: null, to: 'orders.update_status' }])

      // Blocking and points are separate permissions: the built-in Operator can see customers but change neither.
      const operator = await signIn('01912000020', 'operator1')
      await operator.get(api(`/admin/customers/${customer.user.id}`)).expect(200)
      await operator.patch(api(`/admin/customers/${customer.user.id}`)).send({ points: 5 }).expect(403)
      await operator.patch(api(`/admin/customers/${customer.user.id}`)).send({ isBlocked: true }).expect(403)
    })

    it('keeps the Super admin role and its accounts out of reach of other staff managers', async () => {
      const admin = await adminAgent()
      const superAdminId = (await admin.get(api('/admin/auth/me')).expect(200)).body.id as string
      const lead = (await admin.post(api('/admin/roles')).send({ nameBn: 'স্টাফ লিড', nameEn: 'Staff lead', permissions: ['staff.create', 'staff.edit'] }).expect(201)).body
      await admin.post(api('/admin/staff')).send({ name: 'Lead', mobile: '01912000061', password: 'staffpass1', roleId: lead.id }).expect(201)
      const leadAgent = await signIn('01912000061')

      await leadAgent
        .post(api('/admin/staff'))
        .send({ name: 'X', mobile: '01912000062', password: 'staffpass1', roleId: ROLE_ID.SUPER_ADMIN })
        .expect(403)
        .expect(res => expect(res.body.code).toBe('admin.super_only'))
      const op = (await leadAgent.post(api('/admin/staff')).send({ name: 'Y', mobile: '01912000063', password: 'staffpass1', roleId: ROLE_ID.OPERATOR }).expect(201)).body
      expect(op.role).toMatchObject({ id: ROLE_ID.OPERATOR, name: ROLE_NAME.OPERATOR })
      await leadAgent.patch(api(`/admin/staff/${op.id}`)).send({ roleId: ROLE_ID.SUPER_ADMIN }).expect(403)
      await leadAgent.patch(api(`/admin/staff/${superAdminId}`)).send({ isActive: false }).expect(403).expect(res => expect(res.body.code).toBe('admin.super_only'))
      await leadAgent.patch(api(`/admin/staff/${op.id}`)).send({ roleId: ROLE_ID.MANAGER }).expect(200)
      // Without staff.reset_password, no new passwords.
      await leadAgent.patch(api(`/admin/staff/${op.id}`)).send({ password: 'newpass12' }).expect(403)
      await leadAgent.patch(api(`/admin/staff/${op.id}`)).send({ roleId: 'no-such-role' }).expect(400).expect(res => expect(res.body.code).toBe('role.not_found'))

      const stats = (await admin.get(api('/admin/staff/stats')).expect(200)).body as { byRole: { id: string; count: number }[] }
      expect(stats.byRole.find(role => role.id === lead.id)?.count).toBe(1)
    })

    it('lets staff given Roles & permissions manage other roles, only with permissions they hold', async () => {
      const admin = await adminAgent()
      const desk = (await admin.post(api('/admin/roles')).send({ nameBn: 'রোল ডেস্ক', nameEn: 'Role desk', permissions: ['roles.create', 'roles.edit', 'orders.view'] }).expect(201)).body
      expect(desk.permissions).toEqual(['orders.view', 'roles.view', 'roles.create', 'roles.edit'])
      await admin.post(api('/admin/staff')).send({ name: 'Roles', mobile: '01912000064', password: 'staffpass1', roleId: desk.id }).expect(201)
      const agent = await signIn('01912000064')

      const made = (await agent.post(api('/admin/roles')).send({ nameBn: 'দেখা', nameEn: 'Viewer', permissions: ['orders.view'] }).expect(201)).body
      await agent.post(api('/admin/roles')).send({ nameBn: 'ইতিহাস', nameEn: 'Historian', permissions: ['history.view'] }).expect(403).expect(res => expect(res.body.code).toBe('role.beyond_own'))
      await agent.patch(api(`/admin/roles/${made.id}`)).send({ permissions: ['orders.send_price'] }).expect(403).expect(res => expect(res.body.code).toBe('role.beyond_own'))
      await agent.patch(api(`/admin/roles/${made.id}`)).send({ nameEn: 'Order viewer' }).expect(200)
      // Not their own role (that would let them raise themselves), and never the Super admin's.
      await agent.patch(api(`/admin/roles/${desk.id}`)).send({ nameEn: 'Role desk 2' }).expect(403).expect(res => expect(res.body.code).toBe('role.own'))
      await agent.patch(api(`/admin/roles/${ROLE_ID.SUPER_ADMIN}`)).send({ nameEn: 'X' }).expect(400).expect(res => expect(res.body.code).toBe('role.locked'))
      // A permission they lack on someone else's role stays as it is while they change what they hold.
      const managerBefore = (await admin.get(api('/admin/roles')).expect(200)).body.find((role: { id: string }) => role.id === ROLE_ID.MANAGER).permissions as string[]
      await agent.patch(api(`/admin/roles/${ROLE_ID.MANAGER}`)).send({ permissions: managerBefore.filter(permission => permission !== 'history.view') }).expect(403)
      await agent.patch(api(`/admin/roles/${ROLE_ID.MANAGER}`)).send({ permissions: [...managerBefore, 'roles.view'] }).expect(200)
      await admin.patch(api(`/admin/roles/${ROLE_ID.MANAGER}`)).send({ permissions: managerBefore }).expect(200)

      await agent.delete(api(`/admin/roles/${made.id}`)).expect(403)
      await admin.patch(api(`/admin/roles/${desk.id}`)).send({ permissions: [...desk.permissions, 'roles.delete'] }).expect(200)
      await agent.delete(api(`/admin/roles/${made.id}`)).expect(204)
    })

    it('never changes the Super admin role, and deletes a role only once nobody holds it', async () => {
      const admin = await adminAgent()
      await admin.patch(api(`/admin/roles/${ROLE_ID.SUPER_ADMIN}`)).send({ permissions: [] }).expect(400).expect(res => expect(res.body.code).toBe('role.locked'))
      await admin.delete(api(`/admin/roles/${ROLE_ID.SUPER_ADMIN}`)).expect(400)
      await admin.post(api('/admin/roles')).send({ nameBn: 'আরেক ম্যানেজার', nameEn: 'Manager', permissions: [] }).expect(409).expect(res => expect(res.body.code).toBe('role.name_taken'))
      await admin.delete(api(`/admin/roles/${ROLE_ID.MANAGER}`)).expect(409).expect(res => expect(res.body.code).toBe('role.in_use'))

      const spare = (await admin.post(api('/admin/roles')).send({ nameBn: 'অস্থায়ী', nameEn: 'Temporary', permissions: ['history.view'] }).expect(201)).body
      await admin.delete(api(`/admin/roles/${spare.id}`)).expect(204)
      const roles = (await admin.get(api('/admin/roles')).expect(200)).body as { id: string; isSystem: boolean; permissions: string[] }[]
      expect(roles.find(role => role.id === spare.id)).toBeUndefined()
      // The system role comes first and reports every permission.
      expect(roles[0]).toMatchObject({ id: ROLE_ID.SUPER_ADMIN, isSystem: true })
      expect(roles[0]!.permissions.length).toBeGreaterThan(20)
      const actions = (await admin.get(api(`/admin/audit?entityType=ROLE&entityId=${spare.id}`)).expect(200)).body.items.map((entry: { action: string }) => entry.action)
      expect(actions).toEqual(['ROLE_DELETED', 'ROLE_CREATED'])
    })
  })

  describe('LPG', () => {
    type Lpg = ProductDto & { isActive: boolean }
    let admin: Awaited<ReturnType<typeof adminAgent>>
    let igas: Lpg
    let regulator: Lpg
    const addProduct = async (body: object) => (await admin.post(api('/admin/products')).send({ service: 'lpg', ...body }).expect(201)).body as Lpg
    const setPrice = (product: Lpg, variants: object[]) => admin.patch(api(`/admin/products/${product.id}`)).send({ variants })

    // The truncate removed the migration's products and delivery types, so the default charge (80) applies.
    beforeAll(async () => {
      admin = await adminAgent()
      igas = await addProduct({ nameBn: 'আই গ্যাস', nameEn: 'iGas', lpgKind: 'GAS', sortOrder: 1, variants: [{ variety: '12 kg', price: 1450 }, { variety: '35 kg', price: 4100 }] })
      regulator = await addProduct({ nameBn: 'রেগুলেটর', nameEn: 'Regulator', lpgKind: 'ACCESSORY', sortOrder: 3, variants: [{ price: 350 }] })
    })
    afterAll(async () => {
      await prisma.product.deleteMany()
    })

    const orderOf = (mobile: string, total: number, items?: object[]) => ({
      address: 'বাসা ১, মিরপুর',
      contactMobile: mobile,
      schedule,
      total,
      items: items ?? [{ productId: igas.id, variety: '12 kg', count: 2 }, { productId: regulator.id, count: 1 }],
    })
    /** 2 × 1450 + 350 + 80 delivery. */
    const TOTAL = 3330

    it('sells its products on the form in staff’s order, only while every size has a price', async () => {
      // Without a price a product can be prepared, but not switched on.
      await admin.post(api('/admin/products')).send({ service: 'lpg', nameBn: 'যমুনা গ্যাস', lpgKind: 'GAS', variants: [{ variety: '15 kg' }] }).expect(400).expect(res => expect(res.body.code).toBe('product.price_required'))
      const jamuna = await addProduct({ nameBn: 'যমুনা গ্যাস', nameEn: 'Jamuna Gas', lpgKind: 'GAS', sortOrder: 2, isActive: false, variants: [{ variety: '15 kg' }] })
      await admin.patch(api(`/admin/products/${jamuna.id}`)).send({ isActive: true }).expect(400).expect(res => expect(res.body.code).toBe('product.price_required'))
      await setPrice(regulator, []).expect(400).expect(res => expect(res.body.code).toBe('product.price_required'))
      // Every LPG product has a kind, and nothing else does.
      await admin.post(api('/admin/products')).send({ service: 'lpg', nameBn: 'ধরন ছাড়া', isActive: false }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      await admin.post(api('/admin/products')).send({ service: 'bazar', nameBn: 'ধরনসহ', lpgKind: 'GAS' }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))

      const { agent } = await signup('01712000201')
      const form = async () => (await agent.get(api('/products/lpg')).expect(200)).body as { gas: ProductDto[]; accessories: ProductDto[] }
      expect((await form()).gas.map(product => product.name.bn)).toEqual(['আই গ্যাস'])
      await admin.patch(api(`/admin/products/${jamuna.id}`)).send({ isActive: true, variants: [{ variety: '15 kg', price: 1780 }] }).expect(200)
      const { gas, accessories } = await form()
      expect(gas.map(product => product.name.en)).toEqual(['iGas', 'Jamuna Gas'])
      expect(gas[0]).toMatchObject({ lpgKind: 'GAS', variants: [{ variety: '12 kg', price: 1450 }, { variety: '35 kg', price: 4100 }] })
      expect(accessories).toMatchObject([{ name: { bn: 'রেগুলেটর' }, lpgKind: 'ACCESSORY', variants: [{ variety: null, price: 350 }] }])
      await request(app.getHttpServer()).get(api('/products/lpg')).expect(401)
    })

    it('bills an order exactly at once, keeps the prices on it, and staff book it without a quote', async () => {
      const { agent } = await signup('01712000202')
      expect((await agent.get(api('/catalog')).expect(200)).body.pricing.lpgDeliveryFee).toBe(DEFAULT_PRICING.lpgDeliveryFee)
      const order = (await agent.post(api('/orders/lpg')).send(orderOf('01712000202', TOTAL)).expect(201)).body as OrderDetail
      expect(order).toMatchObject({
        service: 'lpg',
        status: 'PENDING',
        summary: 'আই গ্যাস 12 kg × 2, রেগুলেটর × 1',
        itemsTotal: 3250,
        serviceFee: 0,
        deliveryFee: 80,
        total: TOTAL,
        canConfirm: false,
        items: [
          { position: 1, name: 'আই গ্যাস', variety: '12 kg', quantity: '2 pcs', count: 2, unitPrice: 1450, price: 2900 },
          { position: 2, name: 'রেগুলেটর', variety: null, quantity: '1 pcs', count: 1, unitPrice: 350, price: 350 },
        ],
      })
      expect((await prisma.orderItem.findMany({ where: { orderId: order.id }, orderBy: { position: 'asc' } })).map(item => item.productId)).toEqual([igas.id, regulator.id])

      // No quote: the bill was final when it was placed.
      const line = order.items[0]!
      await admin.put(api(`/admin/orders/${order.id}/quote`)).send({ items: [{ id: line.id, name: line.name, quantity: line.quantity, price: 1 }] }).expect(400)
      await admin.patch(api(`/admin/orders/${order.id}/status`)).send({ status: 'BOOKED' }).expect(200)

      // A new price, and even deleting the product, leaves the order as it was billed.
      await setPrice(igas, [{ variety: '12 kg', price: 1500 }, { variety: '35 kg', price: 4100 }]).expect(200)
      const spare = await addProduct({ nameBn: 'পাইপ', lpgKind: 'ACCESSORY', variants: [{ price: 180 }] })
      const pipe = (await agent.post(api('/orders/lpg')).send(orderOf('01712000202', 440, [{ productId: spare.id, count: 2 }])).expect(201)).body as OrderDetail
      await admin.delete(api(`/admin/products/${spare.id}`)).expect(204)
      expect((await agent.get(api(`/orders/${pipe.id}`)).expect(200)).body).toMatchObject({ total: 440, items: [{ name: 'পাইপ', count: 2, unitPrice: 180, price: 360 }] })
      expect((await prisma.orderItem.findFirstOrThrow({ where: { orderId: pipe.id } })).productId).toBeNull()
      expect((await agent.get(api(`/orders/${order.id}`)).expect(200)).body).toMatchObject({ status: 'BOOKED', total: TOTAL, items: [{ unitPrice: 1450 }, {}] })
      await setPrice(igas, [{ variety: '12 kg', price: 1450 }, { variety: '35 kg', price: 4100 }]).expect(200)
    })

    it('refuses a bill the customer did not see, and anything no longer sold, leaving no order behind', async () => {
      const { agent, body } = await signup('01712000203')
      const refused = (order: object, status: number, code: string) => agent.post(api('/orders/lpg')).send(order).expect(status).expect(res => expect(res.body.code).toBe(code))
      const mobile = '01712000203'
      await refused(orderOf(mobile, TOTAL - 1), 409, 'lpg.price_changed')
      await refused(orderOf(mobile, 1530, [{ productId: igas.id, variety: '45 kg', count: 1 }]), 409, 'lpg.unavailable')
      // A product with sizes needs one; it is never guessed.
      await refused(orderOf(mobile, 1530, [{ productId: igas.id, count: 1 }]), 409, 'lpg.unavailable')
      await refused(orderOf(mobile, 80, [{ productId: 'no-such-product', count: 1 }]), 409, 'lpg.unavailable')
      await refused(orderOf(mobile, TOTAL, [{ productId: igas.id, variety: '12 kg', count: 21 }]), 400, 'lpg.items')
      await admin.patch(api(`/admin/products/${regulator.id}`)).send({ isActive: false }).expect(200)
      await refused(orderOf(mobile, TOTAL), 409, 'lpg.unavailable')
      await admin.patch(api(`/admin/products/${regulator.id}`)).send({ isActive: true }).expect(200)
      // Another service's product is not LPG.
      const rice = await prisma.product.create({ data: { service: 'bazar', nameBn: 'চাল (LPG পরীক্ষা)', variants: { create: [{ position: 0, price: 70 }] } } })
      await refused(orderOf(mobile, 150, [{ productId: rice.id, count: 1 }]), 409, 'lpg.unavailable')
      await prisma.product.delete({ where: { id: rice.id } })
      expect(await prisma.order.count({ where: { userId: body.user.id } })).toBe(0)
      expect(await prisma.auditLog.count({ where: { userId: body.user.id, action: 'ORDER_CREATED' } })).toBe(0)
    })

    it('sells a new cylinder of a gas company’s size at its own price, gas included', async () => {
      const SIZES = [{ variety: '12 kg', price: 1450, cylinderPrice: 2850 }, { variety: '35 kg', price: 4100 }]
      // Only a gas has new cylinders, and never for nothing.
      await setPrice(regulator, [{ price: 350, cylinderPrice: 900 }]).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      await setPrice(igas, [{ variety: '12 kg', price: 1450, cylinderPrice: 0 }]).expect(400)
      await admin.post(api('/admin/products')).send({ service: 'bazar', nameBn: 'সিলিন্ডারসহ', variants: [{ price: 10, cylinderPrice: 20 }] }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      await admin.patch(api(`/admin/products/${igas.id}`)).send({ keywords: 'i gas', variants: SIZES }).expect(200)
      expect((await prisma.auditLog.findFirstOrThrow({ where: { entityId: igas.id, action: 'PRODUCT_UPDATED' }, orderBy: { createdAt: 'desc' } })).changes).toContainEqual({ field: 'variants', from: '12 kg ৳1450, 35 kg ৳4100', to: '12 kg ৳1450 (new cylinder ৳2850), 35 kg ৳4100' })

      const { agent, body } = await signup('01712000205')
      const form = (await agent.get(api('/products/lpg')).expect(200)).body as { gas: ProductDto[]; accessories: ProductDto[] }
      expect(form.gas.find(product => product.id === igas.id)).toMatchObject({ keywords: 'i gas', variants: [SIZES[0], { variety: '35 kg', price: 4100, cylinderPrice: null }] })
      expect(form.accessories.flatMap(product => product.variants).some(variant => 'cylinderPrice' in variant)).toBe(false)

      // The same company and size, once as a refill (no flag, as app 1.0.3 sends it) and once new.
      const refill = { productId: igas.id, variety: '12 kg', count: 1 }
      const total = 1450 + 2 * 2850 + 80
      const order = (await agent.post(api('/orders/lpg')).send(orderOf('01712000205', total, [refill, { ...refill, count: 2, newCylinder: true }])).expect(201)).body as OrderDetail
      expect(order).toMatchObject({
        summary: 'আই গ্যাস 12 kg × 1, নতুন সিলিন্ডার + গ্যাস আই গ্যাস 12 kg × 2',
        itemsTotal: 7150,
        total,
        items: [
          { name: 'আই গ্যাস', variety: '12 kg', count: 1, unitPrice: 1450, price: 1450 },
          { name: 'নতুন সিলিন্ডার + গ্যাস', variety: 'আই গ্যাস 12 kg', count: 2, unitPrice: 2850, price: 5700 },
        ],
      })
      expect(await prisma.orderItem.count({ where: { orderId: order.id, productId: igas.id } })).toBe(2)

      // Refused, with nothing written: a price that has changed, a size not sold new, and what never is.
      const refused = (items: object[], sum: number, code: string) => agent.post(api('/orders/lpg')).send(orderOf('01712000205', sum, items)).expect(409).expect(res => expect(res.body.code).toBe(code))
      await setPrice(igas, [{ ...SIZES[0], cylinderPrice: 2900 }, SIZES[1]!]).expect(200)
      await refused([{ ...refill, newCylinder: true }], 2930, 'lpg.price_changed')
      await refused([{ ...refill, variety: '35 kg', newCylinder: true }], 4180, 'lpg.unavailable')
      await refused([{ productId: regulator.id, count: 1, newCylinder: true }], 430, 'lpg.unavailable')
      expect(await prisma.order.count({ where: { userId: body.user.id } })).toBe(1)
      await expect(prisma.productVariant.updateMany({ where: { productId: igas.id }, data: { cylinderPrice: 0 } })).rejects.toThrow()
      await setPrice(igas, [{ variety: '12 kg', price: 1450 }, { variety: '35 kg', price: 4100 }]).expect(200)
    })

    it('holds the prices still while an order is written, and takes many orders at once', async () => {
      // A price change waits for an order that has read the price.
      const done: string[] = []
      const change = prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${igas.id} FOR SHARE`
        const patch = setPrice(igas, [{ variety: '12 kg', price: 1450 }, { variety: '35 kg', price: 4200 }]).expect(200).then(() => done.push('price'))
        await new Promise(resolve => setTimeout(resolve, 400))
        done.push('order')
        return { patch }
      })
      await (await change).patch
      expect(done).toEqual(['order', 'price'])

      // Orders and price changes at the same moment: each order has the bill its customer saw, or none.
      const { agent, body } = await signup('01712000204')
      let placed = 0
      for (let round = 0; round < 6; round++) {
        const [before, after] = round % 2 ? [1600, 1450] : [1450, 1600]
        const total = 2 * before! + 350 + 80
        const [change, ...orders] = await Promise.all([
          setPrice(igas, [{ variety: '12 kg', price: after }]),
          ...Array.from({ length: 5 }, () => agent.post(api('/orders/lpg')).send(orderOf('01712000204', total))),
        ])
        expect(change.status).toBe(200)
        for (const response of orders) {
          if (response.status === 201) {
            placed++
            expect(response.body).toMatchObject({ total, items: [{ unitPrice: before, price: 2 * before! }, { unitPrice: 350 }] })
          } else expect([response.status, response.body.code]).toEqual([409, 'lpg.price_changed'])
        }
      }
      expect(await prisma.order.count({ where: { userId: body.user.id } })).toBe(placed)

      // More orders at once than the database has connections for: they queue, none is stuck.
      const many = await Promise.all(Array.from({ length: 25 }, () => agent.post(api('/orders/lpg')).send(orderOf('01712000204', TOTAL))))
      expect(many.map(response => response.status)).toEqual(many.map(() => 201))
      expect(new Set(many.map(response => response.body.code)).size).toBe(25)
    })

    it('has the database itself refuse a line or a product that makes no sense', async () => {
      const line = await prisma.orderItem.findFirstOrThrow({ where: { count: { not: null } } })
      await expect(prisma.orderItem.update({ where: { id: line.id }, data: { price: line.price! + 1 } })).rejects.toThrow()
      await expect(prisma.orderItem.update({ where: { id: line.id }, data: { count: 0, price: 0 } })).rejects.toThrow()
      await expect(prisma.orderItem.update({ where: { id: line.id }, data: { unitPrice: null } })).rejects.toThrow()
      await expect(prisma.product.create({ data: { service: 'lpg', nameBn: 'ধরন নেই' } })).rejects.toThrow()
      await expect(prisma.product.create({ data: { service: 'bazar', nameBn: 'ধরন আছে', lpgKind: 'GAS' } })).rejects.toThrow()
    })

    it('fills the live price list once (db:seed:lpg), keeping every price staff typed', async () => {
      await prisma.product.deleteMany()
      const seed = () => prisma.$transaction(tx => seedLpg(tx, entry => tx.auditLog.create({ data: toAuditRow(entry) })))
      const sizesOf = async (nameBn: string) =>
        (await prisma.product.findFirstOrThrow({ where: { nameBn }, include: { variants: { orderBy: { position: 'asc' } } } })).variants.map(size => [size.variety, size.price, size.cylinderPrice])
      // As the migrations leave it: on sale only once priced. And a company staff made and priced themselves, one they switched off, and their own regulator.
      await prisma.product.create({ data: { id: 'lpg_jamuna', service: 'lpg', lpgKind: 'GAS', nameBn: 'যমুনা গ্যাস', isActive: false, variants: { create: [{ position: 0, variety: '15 kg' }] } } })
      await addProduct({ nameBn: 'ওমেরা গ্যাস', lpgKind: 'GAS', variants: [{ variety: '45 kg', price: 8100 }, { variety: '12 KG', price: 2199, cylinderPrice: 3333 }] })
      await addProduct({ nameBn: 'সান', lpgKind: 'GAS', isActive: false, variants: [{ variety: '12 kg', price: 2100 }] })
      await addProduct({ nameBn: 'রেগুলেটর', lpgKind: 'ACCESSORY', variants: [{ price: 350 }] })

      expect(await seed()).toEqual({ created: 20, updated: 3, untouched: 1 })
      // The client's own prices, and BERC's for the rest; a new cylinder is the refill and Omera's extra.
      expect(await sizesOf('আই গ্যাস')).toEqual([['12 kg', 2250, 3650], ['25 kg', 4600, 6900]])
      expect(await sizesOf('যমুনা গ্যাস')).toEqual([['5.5 kg', 979, 1979], ['12 kg', 2320, 3720], ['15 kg', 2669, 4269], ['35 kg', 6227, 8727], ['45 kg', 8006, 11306]])
      expect(await sizesOf('ওমেরা গ্যাস')).toEqual([['45 kg', 8100, 11400], ['12 KG', 2199, 3333], ['5.5 kg', 979, 1979], ['25 kg', 4448, 6748], ['35 kg', 6227, 8727]])
      expect(await sizesOf('রেগুলেটর')).toEqual([[null, 350, null]])
      expect(await sizesOf('পাইপ')).toEqual([['5 ft', 107, null], ['10 ft', 128, null]])
      expect((await prisma.product.findMany({ where: { isActive: false } })).map(product => product.nameBn)).toEqual(['সান'])
      expect(await prisma.product.count()).toBe(24)
      expect(await prisma.auditLog.count({ where: { actorType: 'SYSTEM', entityType: 'PRODUCT' } })).toBe(23)

      // Again, after staff changed a price, stopped selling a new cylinder and deleted a company: nothing comes back.
      const igasId = (await prisma.product.findFirstOrThrow({ where: { nameBn: 'আই গ্যাস' } })).id
      await admin.patch(api(`/admin/products/${igasId}`)).send({ variants: [{ variety: '12 kg', price: 2300 }] }).expect(200)
      await admin.delete(api('/admin/products/lpg_teer')).expect(204)
      expect(await seed()).toEqual({ created: 0, updated: 0, untouched: 24 })
      expect(await sizesOf('আই গ্যাস')).toEqual([['12 kg', 2300, null]])
      expect(await prisma.product.count()).toBe(23)
      // And the form sells it.
      const { agent } = await signup('01712000206')
      const form = (await agent.get(api('/products/lpg')).expect(200)).body as { gas: ProductDto[]; accessories: ProductDto[] }
      expect([form.gas.length, form.accessories.length]).toEqual([20, 2])
    })
  })

  describe('delivery types and products', () => {
    const items = [{ name: 'আলু', quantity: '1 কেজি' }]
    const medicines = [{ name: 'Napa', quantity: '1 পাতা', company: 'Beximco', category: 'জ্বর' }]

    // The tests above price bazar and medicine with no delivery types (the Catalog defaults).
    afterAll(async () => {
      await prisma.deliveryOption.deleteMany()
      await prisma.product.deleteMany()
    })

    it('prices and schedules a bazar order by the delivery type chosen; এখনই needs no date or time', async () => {
      const admin = await adminAgent()
      const add = async (body: object) => (await admin.post(api('/admin/catalog/delivery-options')).send(body).expect(201)).body as { id: string }
      const normal = await add({ service: 'bazar', nameBn: 'নরমাল', nameEn: 'Normal', fee: 90 })
      const emergency = await add({ service: 'bazar', nameBn: 'ইমার্জেন্সি', nameEn: 'Emergency', fee: 200, asap: true, sortOrder: 1 })
      expect(emergency).toMatchObject({ service: 'bazar', name: { bn: 'ইমার্জেন্সি', en: 'Emergency' }, fee: 200, asap: true, isActive: true, sortOrder: 1 })

      // Customers get the active types; the default one's charge is still Catalog's bazar delivery charge (app 1.0.0 reads it).
      const { agent } = await signup('01712000061')
      const catalog = (await agent.get(api('/catalog')).expect(200)).body
      expect(catalog.deliveryOptions.bazar.map((option: { id: string }) => option.id)).toEqual([normal.id, emergency.id])
      expect(catalog.deliveryOptions.medicine).toEqual([])
      expect(catalog.pricing.bazarDeliveryFee).toBe(90)

      const base = { address: 'বাসা ১', contactMobile: '01712000061', items }
      // এখনই: today, at the time it is sent, at its own charge.
      const asap = (await agent.post(api('/orders/bazar')).send({ ...base, deliveryOptionId: emergency.id }).expect(201)).body as OrderDetail
      expect(asap).toMatchObject({ deliveryFee: 200, total: 350, scheduledDate: isoDateInBd(), delivery: { name: { bn: 'ইমার্জেন্সি', en: 'Emergency' }, asap: true } })
      expect(asap.scheduledTime).toMatch(/^\d{2}:\d{2}$/)
      // Without a type (app 1.0.0) the order gets the default one, which needs a date and time.
      await agent.post(api('/orders/bazar')).send(base).expect(400).expect(res => expect(res.body.code).toBe('schedule.required'))
      const plain = (await agent.post(api('/orders/bazar')).send({ ...base, schedule }).expect(201)).body as OrderDetail
      expect(plain).toMatchObject({ deliveryFee: 90, scheduledTime: schedule.time, delivery: { name: { en: 'Normal' }, asap: false } })
      await agent.post(api('/orders/bazar')).send({ ...base, schedule, deliveryOptionId: 'nope' }).expect(400).expect(res => expect(res.body.code).toBe('delivery.unavailable'))

      // Staff see it on the order, and the new-order notification flags এখনই.
      expect((await admin.get(api(`/admin/orders/${asap.id}`)).expect(200)).body.delivery).toEqual({ name: { bn: 'ইমার্জেন্সি', en: 'Emergency' }, asap: true })
      const inbox = await waitFor(async () => {
        const items = (await admin.get(api('/admin/notifications')).expect(200)).body.items as { title: { en: string }; body: { bn: string } }[]
        return items.find(item => item.title.en === `New order ${asap.code} (ASAP)`)
      })
      expect(inbox.body.bn).toContain('ইমার্জেন্সি (এখনই)')

      // A change only applies to what is sent, and later orders: this one keeps its name and charge.
      const changed = (await admin.patch(api(`/admin/catalog/delivery-options/${emergency.id}`)).send({ nameEn: 'Urgent', fee: 250 }).expect(200)).body
      expect(changed).toMatchObject({ name: { en: 'Urgent' }, fee: 250, asap: true, isActive: true, sortOrder: 1 })
      await admin.delete(api(`/admin/catalog/delivery-options/${emergency.id}`)).expect(204)
      expect((await agent.get(api(`/orders/${asap.id}`)).expect(200)).body).toMatchObject({ deliveryFee: 200, delivery: { name: { en: 'Emergency' }, asap: true } })
    })

    it('keeps one active delivery type in each service, records each change and is for staff who edit Catalog', async () => {
      const admin = await adminAgent()
      const only = (await admin.post(api('/admin/catalog/delivery-options')).send({ service: 'medicine', nameBn: 'নরমাল', nameEn: 'Normal', fee: 60 }).expect(201)).body as { id: string }
      await admin.patch(api(`/admin/catalog/delivery-options/${only.id}`)).send({ isActive: false }).expect(400).expect(res => expect(res.body.code).toBe('delivery.last_option'))
      await admin.delete(api(`/admin/catalog/delivery-options/${only.id}`)).expect(400).expect(res => expect(res.body.code).toBe('delivery.last_option'))
      const express = (await admin.post(api('/admin/catalog/delivery-options')).send({ service: 'medicine', nameBn: 'এক্সপ্রেস', nameEn: 'Express', fee: 120, sortOrder: 1 }).expect(201)).body as { id: string }
      await admin.patch(api(`/admin/catalog/delivery-options/${only.id}`)).send({ isActive: false }).expect(200)
      await admin.delete(api(`/admin/catalog/delivery-options/${express.id}`)).expect(400).expect(res => expect(res.body.code).toBe('delivery.last_option'))

      // Staff still see a type that is off; customers don't, and can't order with it.
      expect((await admin.get(api('/admin/catalog')).expect(200)).body.deliveryOptions.medicine).toHaveLength(2)
      const { agent } = await signup('01712000062')
      expect((await agent.get(api('/catalog')).expect(200)).body.deliveryOptions.medicine.map((option: { id: string }) => option.id)).toEqual([express.id])
      const order = { address: 'বাসা ২', contactMobile: '01712000062', schedule, items: medicines }
      await agent.post(api('/orders/medicine')).send({ ...order, deliveryOptionId: only.id }).expect(400).expect(res => expect(res.body.code).toBe('delivery.unavailable'))
      expect((await agent.post(api('/orders/medicine')).send(order).expect(201)).body).toMatchObject({ deliveryFee: 120, total: 120, delivery: { name: { en: 'Express' } } })

      const log = (await admin.get(api(`/admin/audit?entityType=DELIVERY_OPTION&entityId=${only.id}`)).expect(200)).body.items
      expect(log.map((entry: { action: string }) => entry.action)).toEqual(['DELIVERY_OPTION_UPDATED', 'DELIVERY_OPTION_CREATED'])
      expect(log[0].changes).toEqual([{ field: 'isActive', from: true, to: false }])

      await admin.post(api('/admin/staff')).send({ name: 'Op', mobile: '01912000081', password: 'staffpass1', roleId: ROLE_ID.OPERATOR }).expect(201)
      const operator = request.agent(app.getHttpServer())
      await operator.post(api('/admin/auth/login')).send({ mobile: '01912000081', password: 'staffpass1' }).expect(200)
      await operator.post(api('/admin/catalog/delivery-options')).send({ service: 'bazar', nameBn: 'ক', nameEn: 'K', fee: 1 }).expect(403)
      await operator.post(api('/admin/products')).send({ service: 'bazar', nameBn: 'ক' }).expect(403)
    })

    it('lets staff set up products that the bazar and medicine lists suggest, best matches first', async () => {
      const admin = await adminAgent()
      const add = async (body: object) => (await admin.post(api('/admin/products')).send(body).expect(201)).body as ProductDto & { isActive: boolean; sortOrder: number }
      const potato = await add({ service: 'bazar', nameBn: 'আলু', nameEn: 'Potato', quantity: '1 কেজি', variants: [{ variety: 'দেশি' }], keywords: 'alu, aloo' })
      expect(potato).toMatchObject({ name: { bn: 'আলু', en: 'Potato' }, quantity: '1 কেজি', variety: 'দেশি', price: null, variants: [{ variety: 'দেশি', price: null }], company: null, isActive: true, sortOrder: 0 })
      await admin.post(api('/admin/products')).send({ service: 'bazar', nameBn: 'আলু' }).expect(409).expect(res => expect(res.body.code).toBe('product.name_taken'))
      await add({ service: 'bazar', nameBn: 'মিষ্টি আলু', nameEn: 'Sweet potato' })
      await add({ service: 'bazar', nameBn: 'আলুবোখারা', isActive: false })
      const taro = await add({ service: 'bazar', nameBn: 'কচু' })
      await add({ service: 'medicine', nameBn: 'নাপা ৫০০', nameEn: 'Napa 500', quantity: '1 পাতা', company: 'Beximco', category: 'জ্বর', keywords: 'paracetamol' })

      const { agent } = await signup('01712000063')
      const search = async (service: string, q: string) =>
        ((await agent.get(api('/products')).query({ service, q }).expect(200)).body as ProductDto[]).map(product => product.name.bn)
      // A name that starts with the words first; a switched-off product never shows; English falls back to Bangla.
      expect(await search('bazar', 'আলু')).toEqual(['আলু', 'মিষ্টি আলু'])
      expect(await search('bazar', 'ALU')).toEqual(['আলু'])
      expect(await search('medicine', 'আলু')).toEqual([])
      const [napa] = (await agent.get(api('/products')).query({ service: 'medicine', q: 'PARA' }).expect(200)).body as ProductDto[]
      expect(napa).toEqual({ id: expect.any(String), service: 'medicine', name: { bn: 'নাপা ৫০০', en: 'Napa 500' }, quantity: '1 পাতা', variety: null, company: 'Beximco', category: 'জ্বর', price: null, variants: [], lpgKind: null, imageUrl: null })
      await agent.get(api('/products')).query({ service: 'parcel', q: 'x' }).expect(400)
      await agent.get(api('/admin/products')).expect(401)

      // Staff page through them by service, with a count per service for the tabs.
      expect((await admin.get(api('/admin/products')).query({ service: 'bazar', limit: 2 }).expect(200)).body).toMatchObject({ total: 4, page: 1, limit: 2, pageCount: 2 })
      expect((await admin.get(api('/admin/products/stats')).query({ q: 'আলু' }).expect(200)).body).toEqual({ total: 3, byService: { bazar: 3, medicine: 0, lpg: 0 } })
      expect((await admin.get(api('/admin/products/stats')).query({ active: 'false' }).expect(200)).body.total).toBe(1)

      // An edit changes only what it sends: hiding keeps the order and the details.
      await admin.patch(api(`/admin/products/${potato.id}`)).send({ sortOrder: 5 }).expect(200)
      expect((await admin.patch(api(`/admin/products/${potato.id}`)).send({ isActive: false }).expect(200)).body).toMatchObject({ isActive: false, sortOrder: 5, variety: 'দেশি', keywords: 'alu, aloo' })
      expect(await search('bazar', 'আলু')).toEqual(['মিষ্টি আলু'])
      await admin.delete(api(`/admin/products/${taro.id}`)).expect(204)
      const actions = (await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${potato.id}`)).expect(200)).body.items.map((entry: { action: string }) => entry.action)
      expect(actions).toEqual(['PRODUCT_UPDATED', 'PRODUCT_UPDATED', 'PRODUCT_CREATED'])
      expect((await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${taro.id}`)).expect(200)).body.items[0].action).toBe('PRODUCT_DELETED')
    })

    it('sells every bazar product retail, and only the ones staff choose wholesale', async () => {
      const admin = await adminAgent()
      type Tile = { id: string; productCount: number; wholesaleCount: number }
      const grains = (await admin.post(api('/admin/home/categories')).send({ nameBn: 'চাল-ডাল (পাইকারি)' }).expect(201)).body as Tile
      expect(grains).toMatchObject({ productCount: 0, wholesaleCount: 0 })
      const add = async (body: object) => (await admin.post(api('/admin/products')).send({ service: 'bazar', homeCategoryId: grains.id, ...body }).expect(201)).body as AdminProductDto
      // Retail unless told otherwise.
      const miniket = await add({ nameBn: 'মিনিকেট চাল (পাইকারি)', keywords: 'bulkrice', sortOrder: 1 })
      const atash = await add({ nameBn: 'আটাশ চাল (পাইকারি)', keywords: 'bulkrice', sortOrder: 2, wholesale: true })
      const hidden = await add({ nameBn: 'ময়দা (পাইকারি)', keywords: 'bulkrice', sortOrder: 3, wholesale: true, isActive: false })
      expect([miniket.wholesale, atash.wholesale, hidden.wholesale]).toEqual([false, true, true])

      const { agent } = await signup('01712000068')
      const names = (rows: ProductDto[]) => rows.map(row => row.name.bn)
      const search = async (wholesale?: string) => names((await agent.get(api('/products')).query({ service: 'bazar', q: 'bulkrice', ...(wholesale ? { wholesale } : {}) }).expect(200)).body)
      const page = async (wholesale?: string) => (await agent.get(api(`/products/categories/${grains.id}`)).query(wholesale ? { wholesale } : {}).expect(200)).body as { category: Tile; products: ProductDto[] }
      const both = ['মিনিকেট চাল (পাইকারি)', 'আটাশ চাল (পাইকারি)']
      // Without the word (an app that doesn't know it) everything shows, as before.
      for (const word of [undefined, 'false']) {
        expect(await search(word)).toEqual(both)
        expect(names((await page(word)).products)).toEqual(both)
      }
      expect(await search('true')).toEqual(['আটাশ চাল (পাইকারি)'])
      expect(names((await page('true')).products)).toEqual(['আটাশ চাল (পাইকারি)'])
      await agent.get(api('/products')).query({ service: 'bazar', q: 'bulkrice', wholesale: 'maybe' }).expect(400)
      // Both counts stay the tile's, whichever list is asked for; Home and the panel have them too.
      const tile = async () => ((await request(app.getHttpServer()).get(api('/home')).expect(200)).body.categories as Tile[]).find(row => row.id === grains.id)
      for (const found of [(await page('true')).category, (await page()).category, await tile()]) expect(found).toMatchObject({ productCount: 2, wholesaleCount: 1 })

      // Staff switch it with one field; an edit without it keeps it, and only a change is in the history.
      expect((await admin.patch(api(`/admin/products/${miniket.id}`)).send({ wholesale: true }).expect(200)).body).toMatchObject({ wholesale: true, sortOrder: 1, keywords: 'bulkrice' })
      expect((await admin.patch(api(`/admin/products/${miniket.id}`)).send({ sortOrder: 4 }).expect(200)).body.wholesale).toBe(true)
      await admin.patch(api(`/admin/products/${miniket.id}`)).send({ wholesale: true }).expect(200)
      expect(await search('true')).toEqual(['আটাশ চাল (পাইকারি)', 'মিনিকেট চাল (পাইকারি)'])
      expect(await tile()).toMatchObject({ productCount: 2, wholesaleCount: 2 })
      const changes = async (id: string) =>
        ((await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${id}`)).expect(200)).body.items as { changes: { field: string }[] }[]).map(entry => entry.changes.filter(change => change.field === 'wholesale'))
      expect(await changes(miniket.id)).toEqual([[], [{ field: 'wholesale', from: false, to: true }], []])
      expect(await changes(atash.id)).toEqual([[{ field: 'wholesale', from: false, to: true }]])

      // The panel's filter, in the list and in the tabs' counts.
      await admin.patch(api(`/admin/products/${miniket.id}`)).send({ wholesale: false }).expect(200)
      await admin.post(api('/admin/products')).send({ service: 'medicine', nameBn: 'ঔষুধ (পাইকারি)', keywords: 'bulkrice' }).expect(201)
      const filtered = async (query: object) => {
        const [list, stats] = await Promise.all([admin.get(api('/admin/products')).query({ q: 'bulkrice', ...query }).expect(200), admin.get(api('/admin/products/stats')).query({ q: 'bulkrice', ...query }).expect(200)])
        return [list.body.total, stats.body.byService.bazar, stats.body.byService.medicine]
      }
      expect(await filtered({})).toEqual([4, 3, 1])
      expect(await filtered({ wholesale: 'true' })).toEqual([2, 2, 0])
      expect(await filtered({ wholesale: 'false' })).toEqual([1, 1, 0])

      // Only bazar has the two kinds, in the API and in the database.
      const medicine = { service: 'medicine', nameBn: 'নাপা (পাইকারি)' }
      await admin.post(api('/admin/products')).send({ ...medicine, wholesale: true }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      const napa = (await admin.post(api('/admin/products')).send({ ...medicine, wholesale: false }).expect(201)).body as AdminProductDto
      await admin.patch(api(`/admin/products/${napa.id}`)).send({ wholesale: true }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      await expect(prisma.product.update({ where: { id: napa.id }, data: { wholesale: true } })).rejects.toThrow()
    })

    it('keeps a wholesale price beside the retail one, and starts a wholesale line from it', async () => {
      const admin = await adminAgent()
      const patch = (id: string, body: object) => admin.patch(api(`/admin/products/${id}`)).send(body)
      const prices = (product: ProductDto) => product.variants.map(variant => [variant.variety, variant.price, variant.wholesalePrice])
      const variants = [{ variety: 'দেশি', price: 80, wholesalePrice: 65 }, { variety: 'হাইব্রিড', price: 70 }, { variety: 'লাল', wholesalePrice: 50 }]
      const potato = (await admin.post(api('/admin/products')).send({ service: 'bazar', nameBn: 'আলু (দুই দর)', nameEn: 'Potato (two prices)', quantity: '1 কেজি', wholesale: true, variants }).expect(201)).body as AdminProductDto
      const all = [['দেশি', 80, 65], ['হাইব্রিড', 70, null], ['লাল', null, 50]]
      expect(prices(potato)).toEqual(all)

      const { agent } = await signup('01712000075')
      const found = async (wholesale?: string) => ((await agent.get(api('/products')).query({ service: 'bazar', q: 'আলু (দুই দর)', ...(wholesale ? { wholesale } : {}) }).expect(200)).body as ProductDto[])[0]
      // Both lists get both prices, since an item may be added before the customer chooses; `price` stays the retail one.
      expect([prices((await found())!), prices((await found('true'))!)]).toEqual([all, all])

      const place = async (wholesale: boolean) =>
        (
          await agent
            .post(api('/orders/bazar'))
            .send({
              wholesale,
              address: 'বাসা ১',
              contactMobile: '01712000075',
              schedule,
              items: [
                { name: 'আলু (দুই দর)', quantity: '20 কেজি', variety: 'দেশি', productId: potato.id },
                { name: 'Potato (two prices)', quantity: '১ মণ', productId: potato.id },
                { name: 'আলু (দুই দর)', quantity: '10 কেজি', variety: 'হাইব্রিড', productId: potato.id },
                { name: 'আলু (দুই দর)', quantity: '10 কেজি', variety: 'লাল', productId: potato.id },
                { name: 'আলু (দুই দর)', quantity: '10 কেজি', variety: 'দেশি' },
              ],
            })
            .expect(201)
        ).body as OrderDetail
      // A variety without the list's own price is for staff to price, never at the other list's.
      const [bulk, retail] = [await place(true), await place(false)]
      expect(bulk.items.map(item => item.price)).toEqual([1300, 2600, null, 500, null])
      expect(retail.items.map(item => item.price)).toEqual([1600, 3200, 700, null, null])
      // The bill stays the fees until staff send the price.
      for (const order of [bulk, retail]) expect(order).toMatchObject({ status: 'PENDING', itemsTotal: 0, canConfirm: false })

      // Switched to খুচরা only: customers no longer get the price, a wholesale order isn't priced by it, and staff keep it.
      expect(prices((await patch(potato.id, { wholesale: false }).expect(200)).body)).toEqual(all)
      expect(prices((await found())!)).toEqual([['দেশি', 80, null], ['হাইব্রিড', 70, null], ['লাল', null, null]])
      expect((await place(true)).items.map(item => item.price)).toEqual([null, null, null, null, null])
      expect(prices((await patch(potato.id, { wholesale: true }).expect(200)).body)).toEqual(all)

      // The history has both prices.
      await patch(potato.id, { variants: [{ variety: 'দেশি', price: 80, wholesalePrice: 60 }] }).expect(200)
      const [latest] = (await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${potato.id}`)).expect(200)).body.items
      expect(latest.changes).toEqual([{ field: 'variants', from: 'দেশি ৳80 (wholesale ৳65), হাইব্রিড ৳70, লাল (wholesale ৳50)', to: 'দেশি ৳80 (wholesale ৳60)' }])

      // Only bazar has it, and it is a price: left out, never 0 (the database checks that too).
      for (const body of [{ service: 'medicine', nameBn: 'নাপা (দুই দর)', variants: [{ variety: 'ক', wholesalePrice: 5 }] }, { service: 'lpg', lpgKind: 'GAS', nameBn: 'গ্যাস (দুই দর)', variants: [{ variety: '12 kg', price: 10, wholesalePrice: 5 }] }, { service: 'bazar', nameBn: 'শূন্য (দুই দর)', variants: [{ price: 10, wholesalePrice: 0 }] }]) {
        await admin.post(api('/admin/products')).send(body).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      }
      await expect(prisma.productVariant.updateMany({ where: { productId: potato.id }, data: { wholesalePrice: 0 } })).rejects.toThrow()
    })

    it('lists a Home category’s products on its page, with their pictures', async () => {
      const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000', 'hex')
      const pdf = Buffer.from('%PDF-1.4 not a picture', 'latin1')
      const admin = await adminAgent()
      const fish = (await admin.post(api('/admin/home/categories')).send({ nameBn: 'মাছ (পরীক্ষা)', nameEn: 'Fish (test)', tone: 'blue' }).expect(201)).body as { id: string; productCount: number }
      expect(fish.productCount).toBe(0)
      const meat = (await admin.post(api('/admin/home/categories')).send({ nameBn: 'মাংস (পরীক্ষা)' }).expect(201)).body as { id: string }
      const add = async (body: object) => (await admin.post(api('/admin/products')).send(body).expect(201)).body as ProductDto & { homeCategoryId: string | null; homeCategoryName: { bn: string } | null; uploaded: boolean }
      const hilsa = await add({ service: 'bazar', nameBn: 'ইলিশ (পরীক্ষা)', quantity: '1 কেজি', keywords: 'ilish', homeCategoryId: fish.id, sortOrder: 2 })
      expect(hilsa).toMatchObject({ homeCategoryId: fish.id, homeCategoryName: { bn: 'মাছ (পরীক্ষা)', en: 'Fish (test)' }, uploaded: false, imageUrl: null })
      const rohu = await add({ service: 'bazar', nameBn: 'রুই (পরীক্ষা)', homeCategoryId: fish.id, sortOrder: 1 })
      await add({ service: 'bazar', nameBn: 'পাঙ্গাস (পরীক্ষা)', homeCategoryId: fish.id, isActive: false })
      const loose = await add({ service: 'bazar', nameBn: 'লবণ (পরীক্ষা)' })
      expect(loose.homeCategoryId).toBeNull()

      // A category is for bazar products, and must exist.
      await admin.post(api('/admin/products')).send({ service: 'medicine', nameBn: 'স্যালাইন (পরীক্ষা)', homeCategoryId: fish.id }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      await admin.post(api('/admin/products')).send({ service: 'bazar', nameBn: 'কাতলা (পরীক্ষা)', homeCategoryId: 'no-such-category' }).expect(400).expect(res => expect(res.body.code).toBe('product.category_missing'))

      // Home counts each tile's active products; the page lists them in staff's order.
      const tile = async (id: string) => ((await request(app.getHttpServer()).get(api('/home')).expect(200)).body.categories as { id: string; productCount: number }[]).find(row => row.id === id)
      expect((await tile(fish.id))?.productCount).toBe(2)
      expect((await tile(meat.id))?.productCount).toBe(0)
      const { agent } = await signup('01712000064')
      const page = (await agent.get(api(`/products/categories/${fish.id}`)).expect(200)).body as { category: { id: string; productCount: number }; products: ProductDto[] }
      expect(page.category).toMatchObject({ id: fish.id, name: { bn: 'মাছ (পরীক্ষা)' }, productCount: 2 })
      expect(page.products.map(product => product.name.bn)).toEqual(['রুই (পরীক্ষা)', 'ইলিশ (পরীক্ষা)'])
      await request(app.getHttpServer()).get(api(`/products/categories/${fish.id}`)).expect(401)
      await agent.get(api('/products/categories/no-such-category')).expect(404)
      await admin.patch(api(`/admin/home/categories/${meat.id}`)).send({ isActive: false }).expect(200)
      await agent.get(api(`/products/categories/${meat.id}`)).expect(404)

      // Staff filter by category (or none), and pick from every tile with its count.
      const names = async (category: string) => ((await admin.get(api('/admin/products')).query({ category }).expect(200)).body.items as { nameBn: string }[]).map(row => row.nameBn)
      expect(await names(fish.id)).toEqual(['পাঙ্গাস (পরীক্ষা)', 'রুই (পরীক্ষা)', 'ইলিশ (পরীক্ষা)'])
      expect(await names('none')).toContain('লবণ (পরীক্ষা)')
      expect(await names('none')).not.toContain('রুই (পরীক্ষা)')
      const tiles = (await admin.get(api('/admin/products/categories')).expect(200)).body as { id: string; productCount: number; isActive: boolean }[]
      expect(tiles.find(row => row.id === fish.id)).toMatchObject({ productCount: 3, isActive: true })
      expect(tiles.find(row => row.id === meat.id)).toMatchObject({ productCount: 0, isActive: false })

      // A picture: checked, served to anyone with a URL that changes, then removed.
      await admin.put(api(`/admin/products/${rohu.id}/image`)).attach('file', pdf, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(400).expect(res => expect(res.body.code).toBe('image.invalid'))
      const pictured = (await admin.put(api(`/admin/products/${rohu.id}/image`)).attach('file', png, { filename: 'a.png', contentType: 'image/png' }).expect(200)).body as { imageUrl: string; uploaded: boolean }
      expect(pictured.uploaded).toBe(true)
      expect(pictured.imageUrl).toMatch(new RegExp(`^/${API_PREFIX}/products/${rohu.id}/image\\?v=\\d+$`))
      const picture = await request(app.getHttpServer()).get(pictured.imageUrl).expect(200)
      expect(picture.headers['content-type']).toBe('image/png')
      expect(picture.headers['cache-control']).toContain('public')
      expect(((await agent.get(api(`/products/categories/${fish.id}`)).expect(200)).body.products[0] as ProductDto).imageUrl).toBe(pictured.imageUrl)
      await new Promise(resolve => setTimeout(resolve, 5))
      const replaced = (await admin.put(api(`/admin/products/${rohu.id}/image`)).attach('file', png, { filename: 'b.png', contentType: 'image/png' }).expect(200)).body as { imageUrl: string }
      expect(replaced.imageUrl).not.toBe(pictured.imageUrl)
      expect(((await agent.get(api('/products')).query({ service: 'bazar', q: 'রুই (পরীক্ষা)' }).expect(200)).body as ProductDto[])[0]?.imageUrl).toBe(replaced.imageUrl)
      expect((await admin.delete(api(`/admin/products/${rohu.id}/image`)).expect(200)).body).toMatchObject({ imageUrl: null, uploaded: false })
      await request(app.getHttpServer()).get(api(`/products/${rohu.id}/image`)).expect(404)

      // History names the category, never its id; a PATCH without it leaves it alone.
      await admin.patch(api(`/admin/products/${hilsa.id}`)).send({ homeCategoryId: meat.id }).expect(200)
      expect((await admin.patch(api(`/admin/products/${hilsa.id}`)).send({ quantity: '2 কেজি' }).expect(200)).body).toMatchObject({ homeCategoryId: meat.id, quantity: '2 কেজি' })
      const entries = (await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${hilsa.id}`)).expect(200)).body.items as { action: string; changes: { field: string; from: unknown; to: unknown }[] }[]
      expect(entries.flatMap(entry => entry.changes).filter(change => change.field === 'homeCategory')).toEqual([
        { field: 'homeCategory', from: 'মাছ (পরীক্ষা)', to: 'মাংস (পরীক্ষা)' },
        { field: 'homeCategory', from: null, to: 'মাছ (পরীক্ষা)' },
      ])
      const rohuEntries = (await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${rohu.id}`)).expect(200)).body.items as { changes: { field: string; to: unknown }[] }[]
      expect(rohuEntries.flatMap(entry => entry.changes).filter(change => change.field === 'image').map(change => change.to)).toEqual(['removed', 'replaced', 'added'])

      // Deleting the tile keeps its products, uncategorised; deleting a product takes its picture with it.
      await admin.delete(api(`/admin/home/categories/${meat.id}`)).expect(204)
      expect((await prisma.product.findUniqueOrThrow({ where: { id: hilsa.id } })).homeCategoryId).toBeNull()
      await admin.put(api(`/admin/products/${rohu.id}/image`)).attach('file', png, { filename: 'c.png', contentType: 'image/png' }).expect(200)
      await admin.delete(api(`/admin/products/${rohu.id}`)).expect(204)
      await request(app.getHttpServer()).get(api(`/products/${rohu.id}/image`)).expect(404)
    })

    it('prices a bazar line from its variety and amount while it keeps the product’s name; staff confirm it in the quote', async () => {
      const admin = await adminAgent()
      const add = async (body: object) => (await admin.post(api('/admin/products')).send(body).expect(201)).body as ProductDto
      const rui = await add({
        service: 'bazar',
        nameBn: 'রুই (দর)',
        nameEn: 'Rohu (price)',
        quantity: '1 কেজি',
        variants: [{ variety: 'পুকুরের', price: 345 }, { variety: ' নদীর ', price: 480 }, { variety: 'চাষের' }],
      })
      // The first variety is the one app 1.0.x knows.
      expect(rui).toMatchObject({ variety: 'পুকুরের', price: 345, variants: [{ variety: 'পুকুরের', price: 345 }, { variety: 'নদীর', price: 480 }, { variety: 'চাষের', price: null }] })
      const unpriced = await add({ service: 'bazar', nameBn: 'কাতলা (দর)' })
      expect(unpriced).toMatchObject({ variety: null, price: null, variants: [] })

      // Varieties are for bazar products only, each named once.
      await admin.post(api('/admin/products')).send({ service: 'medicine', nameBn: 'নাপা (দর)', variants: [{ price: 12 }] }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      const napa = await add({ service: 'medicine', nameBn: 'নাপা (দর)' })
      await admin.patch(api(`/admin/products/${napa.id}`)).send({ variants: [{ price: 12 }] }).expect(400)
      await admin.patch(api(`/admin/products/${napa.id}`)).send({ variants: [] }).expect(200)
      await admin
        .patch(api(`/admin/products/${unpriced.id}`))
        .send({ variants: [{ variety: 'নদীর' }, { variety: 'নদীর ', price: 1 }] })
        .expect(400)
        .expect(res => expect(res.body.code).toBe('product.variety_twice'))

      // A patch with varieties replaces them, in the order sent; one without leaves them. History shows the list as text.
      const sized = await admin.patch(api(`/admin/products/${unpriced.id}`)).send({ variants: [{ variety: 'বড়', price: 400 }, { price: 300 }] }).expect(200)
      expect(sized.body.variants).toEqual([{ variety: 'বড়', price: 400, wholesalePrice: null }, { variety: null, price: 300, wholesalePrice: null }])
      expect((await admin.patch(api(`/admin/products/${unpriced.id}`)).send({ sortOrder: 3 }).expect(200)).body.variants).toHaveLength(2)
      expect((await admin.patch(api(`/admin/products/${unpriced.id}`)).send({ variants: [] }).expect(200)).body).toMatchObject({ variety: null, price: null, variants: [] })
      const changes = ((await admin.get(api(`/admin/audit?entityType=PRODUCT&entityId=${unpriced.id}`)).expect(200)).body.items as { changes: { field: string; from: unknown; to: unknown }[] }[])
        .flatMap(entry => entry.changes)
        .filter(change => change.field === 'variants')
      expect(changes).toEqual([
        { field: 'variants', from: 'বড় ৳400, ৳300', to: null },
        { field: 'variants', from: null, to: 'বড় ৳400, ৳300' },
      ])

      const { agent } = await signup('01712000067')
      expect(((await agent.get(api('/products')).query({ service: 'bazar', q: 'রুই (দর)' }).expect(200)).body as ProductDto[])[0]?.variants).toHaveLength(3)
      const order = await agent
        .post(api('/orders/bazar'))
        .send({
          address: 'বাসা ১',
          contactMobile: '01712000067',
          schedule,
          items: [
            // Picked, in either language: the variety's price times the amount (no variety: the first).
            { name: 'রুই (দর)', quantity: '2 কেজি', variety: 'পুকুরের', productId: rui.id },
            { name: 'Rohu (price)', quantity: '৫০০ গ্রাম', variety: 'নদীর', productId: rui.id },
            { name: 'রুই (দর)', quantity: 'আধা কেজি', productId: rui.id },
            { name: 'রুই (দর)', quantity: '2', variety: 'পুকুরের', productId: rui.id },
            // An amount it can't read, a variety without a price, one the product doesn't have: staff price them.
            { name: 'রুই (দর)', quantity: 'বড় দেখে', variety: 'পুকুরের', productId: rui.id },
            { name: 'রুই (দর)', quantity: '1 কেজি', variety: 'চাষের', productId: rui.id },
            { name: 'রুই (দর)', quantity: '1 কেজি', variety: 'দেশি', productId: rui.id },
            // Renamed after picking, a typed item, a product with no price, an unknown id, a price sent: none is priced.
            { name: 'ইলিশ', quantity: '1 কেজি', variety: 'পুকুরের', productId: rui.id },
            { name: 'আলু', quantity: '1 কেজি' },
            { name: 'কাতলা (দর)', quantity: '1 কেজি', productId: unpriced.id },
            { name: 'রুই (দর)', quantity: '1 কেজি', productId: 'prod_missing', price: 1 },
          ],
        })
        .expect(201)
      expect(order.body.items.map((item: { price: number | null }) => item.price)).toEqual([690, 240, 173, 690, null, null, null, null, null, null, null])
      // The bill stays the fees until staff send the price.
      expect(order.body).toMatchObject({ status: 'PENDING', itemsTotal: 0, canConfirm: false })

      // A wholesale list needs 10 kg in all: only amounts written in a weight count.
      const place = (body: object) => agent.post(api('/orders/bazar')).send({ address: 'বাসা ১', contactMobile: '01712000067', schedule, ...body })
      const short = [[['আলু', '9 কেজি']], [['আলু', '10']], [['ডিম', '10 হালি']], [['আলু', '6 কেজি'], ['পেঁয়াজ', '3 কেজি'], ['ডিম', '5 হালি']]]
      for (const lines of short) {
        const items = lines.map(([name, quantity]) => ({ name, quantity }))
        await place({ wholesale: true, items }).expect(400).expect(res => expect(res.body.code).toBe('bazar.wholesale_min'))
        expect((await place({ wholesale: false, items }).expect(201)).body.wholesale).toBe(false)
      }
      const before = await prisma.order.count({ where: { wholesale: true, contactMobile: '01712000067' } })
      expect(before).toBe(0)

      // 6 + 4 kg is enough. Rui has খুচরা prices only, so no line starts with one.
      const bulk = (
        await place({
          wholesale: true,
          items: [
            { name: 'রুই (দর)', quantity: '6 কেজি', variety: 'পুকুরের', productId: rui.id },
            { name: 'পেঁয়াজ', quantity: '৪ কেজি' },
            { name: 'ডিম', quantity: '2 হালি' },
          ],
        }).expect(201)
      ).body as OrderDetail
      expect(bulk).toMatchObject({ wholesale: true, status: 'PENDING', itemsTotal: 0 })
      expect(bulk.items.map(item => item.price)).toEqual([null, null, null])
      expect((await place({ wholesale: true, items: [{ name: 'আলু', quantity: '১ মণ' }] }).expect(201)).body.wholesale).toBe(true)
      // An app that doesn't know the choice orders retail.
      expect(order.body.wholesale).toBe(false)

      // The shop's name: blank is refused, an app without the box (as above) still orders, and a retail order has none.
      const rice = { items: [{ name: 'চাল', quantity: '50 কেজি' }] }
      await place({ wholesale: true, placeName: '  ', ...rice }).expect(400).expect(res => expect(res.body.code).toBe('bazar.place_name'))
      await place({ wholesale: true, placeName: 'ক'.repeat(121), ...rice }).expect(400).expect(res => expect(res.body.code).toBe('field.invalid'))
      const shop = (await place({ wholesale: true, placeName: ' মায়ের দোয়া স্টোর ', ...rice }).expect(201)).body as OrderDetail
      expect([shop.placeName, bulk.placeName]).toEqual(['মায়ের দোয়া স্টোর', null])
      expect((await admin.get(api(`/admin/orders/${shop.id}`)).expect(200)).body.placeName).toBe('মায়ের দোয়া স্টোর')
      expect((await place({ wholesale: false, placeName: 'মায়ের দোয়া স্টোর', ...rice }).expect(201)).body.placeName).toBeNull()
      await expect(prisma.order.update({ where: { id: order.body.id }, data: { placeName: 'দোকান' } })).rejects.toThrow()

      // Staff see which kind it is, in the list, the history and the notification; the quote and the confirm are as before.
      const listed = (await admin.get(api('/admin/orders')).query({ q: bulk.code }).expect(200)).body.items as OrderSummary[]
      expect(listed.map(item => [item.code, item.wholesale])).toEqual([[bulk.code, true]])
      expect((await admin.get(api(`/admin/orders/${bulk.id}/history`)).expect(200)).body[0]).toMatchObject({ action: 'ORDER_CREATED', meta: { service: 'bazar', wholesale: true } })
      const quoted = await admin
        .put(api(`/admin/orders/${bulk.id}/quote`))
        .send({ items: bulk.items.map(item => ({ id: item.id, name: item.name, quantity: item.quantity, price: 100 })) })
        .expect(200)
      expect(quoted.body).toMatchObject({ status: 'QUOTED', wholesale: true, itemsTotal: 300 })
      const booked = await agent.post(api(`/orders/${bulk.id}/confirm`)).send({ total: quoted.body.total, quoteVersion: 1 }).expect(200)
      expect(booked.body).toMatchObject({ status: 'BOOKED', wholesale: true })

      // Only a bazar order can be wholesale.
      await expect(prisma.order.update({ where: { id: bulk.id }, data: { service: 'medicine' } })).rejects.toThrow()

      // A switched-off product prices nothing.
      await admin.patch(api(`/admin/products/${rui.id}`)).send({ isActive: false }).expect(200)
      const later = await agent
        .post(api('/orders/bazar'))
        .send({ address: 'বাসা ১', contactMobile: '01712000067', schedule, items: [{ name: 'রুই (দর)', quantity: '1 কেজি', productId: rui.id }] })
        .expect(201)
      expect(later.body.items[0].price).toBeNull()
    })
  })

  describe('refer & share', () => {
    type Agent = Awaited<ReturnType<typeof adminAgent>>
    let admin: Agent
    let next = 1
    /** A fresh mobile number of this suite's own. */
    const mobile = () => `013120${String(next++).padStart(5, '0')}`

    /** Signs up, with a friend's code when given, and returns the customer. */
    const join = async (referralCode?: string, name = 'বন্ধু মিয়া') => {
      const number = mobile()
      const agent = request.agent(app.getHttpServer())
      const { body } = await agent.post(api('/auth/signup')).send({ name, mobile: number, password: 'secret12', location: { address: 'উত্তরা, ঢাকা' }, referralCode }).expect(201)
      return { agent, id: body.user.id as string, mobile: number }
    }
    const me = async (agent: Agent) => (await agent.get(api('/referrals/me')).expect(200)).body as ReferralSummaryDto
    const parcelOf = (extra: object = {}) => ({ product: 'বই', pickupAddress: 'মিরপুর', dropoffAddress: 'উত্তরা', receiverMobile: '01711111111', schedule, ...extra })
    const parcel = async (agent: Agent, extra: object = {}) => (await agent.post(api('/orders/parcel')).send(parcelOf(extra)).expect(201)).body as OrderDetail
    const move = (id: string, status: string) => admin.patch(api(`/admin/orders/${id}/status`)).send({ status }).expect(200)
    /** Places a parcel order and has staff deliver it. */
    const deliver = async (agent: Agent) => {
      const order = await parcel(agent)
      await move(order.id, 'BOOKED')
      await move(order.id, 'COMPLETED')
      return order
    }
    const rules = (change: Partial<ReferralProgram>) => admin.put(api('/admin/referrals/settings')).send({ ...DEFAULT_REFERRAL_PROGRAM, ...change })
    const give = (id: string, count = 1) => admin.post(api(`/admin/customers/${id}/free-deliveries`)).send({ count }).expect(200)
    const isRefused = (status: number, code: string) => (res: { status: number; body: { code: string } }) => expect([res.status, res.body.code]).toEqual([status, code])

    beforeAll(async () => {
      admin = await adminAgent()
    })
    afterEach(async () => {
      await prisma.setting.deleteMany({ where: { key: 'referral.program' } })
    })

    it('gives every customer a code, which a friend signs up with; a wrong code opens no account', async () => {
      const { agent, id } = await join(undefined, 'রহিম উদ্দিন')
      const mine = await me(agent)
      expect(mine.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
      expect(mine).toMatchObject({ pending: 0, qualified: 0, rewards: 0, progress: { count: 0, needed: 10, left: 10 }, freeDeliveries: { available: 0, used: 0, nextExpiresAt: null }, referredBy: null, canClaim: true })

      // Anyone can check a code, and sees only a first name.
      const check = async (code: string) => (await request(app.getHttpServer()).get(api('/referrals/check')).query({ code }).expect(200)).body
      expect(await check(` ${mine.code.toLowerCase()} `)).toEqual({ valid: true, name: 'রহিম' })
      expect(await check('ZZZZZZ')).toEqual({ valid: false, name: null })
      expect(await check('x')).toEqual({ valid: false, name: null })

      const friend = await join(`https://kingfisherbd24.com/r/${mine.code.toLowerCase()}`, 'Karim Ahmed')
      expect(await me(friend.agent)).toMatchObject({ referredBy: 'রহিম', canClaim: false })
      expect(await me(agent)).toMatchObject({ pending: 1, qualified: 0 })
      const friends = (await agent.get(api('/referrals/me/friends')).expect(200)).body
      expect(friends).toMatchObject({ items: [{ name: 'Karim', status: 'PENDING', qualifiedAt: null }], nextCursor: null })
      expect(JSON.stringify(friends)).not.toContain(friend.mobile)
      const told = await waitFor(() => prisma.notification.findFirst({ where: { userId: id, type: 'REFERRAL' } }))
      expect(told).toMatchObject({ titleEn: 'Karim joined with your code', data: { referral: true } })

      const number = mobile()
      const body = { name: 'X', mobile: number, password: 'secret12', location: { address: 'ঢাকা' } }
      const signupWith = (referralCode: string) => request(app.getHttpServer()).post(api('/auth/signup')).send({ ...body, referralCode })
      await signupWith('ZZZZZZ').expect(isRefused(400, 'referral.invalid'))
      await signupWith('abc').expect(res => expect(res.body.issues[0].code).toBe('referral.invalid'))
      expect(await prisma.user.count({ where: { mobile: number } })).toBe(0)
      await signupWith('').expect(201)
      await request(app.getHttpServer()).get(api('/referrals/me')).expect(401)
    })

    it('lets a customer add a code once, before the first order, and never their own or their friend’s', async () => {
      const a = await join()
      const b = await join()
      const codeA = (await me(a.agent)).code
      const codeB = (await me(b.agent)).code
      const claim = (agent: Agent, code: string) => agent.post(api('/referrals/claim')).send({ code })
      await claim(a.agent, codeA).expect(isRefused(400, 'referral.own'))
      await claim(a.agent, 'ZZZZZZ').expect(isRefused(400, 'referral.invalid'))
      expect((await claim(b.agent, codeA).expect(200)).body).toMatchObject({ referredBy: 'বন্ধু', canClaim: false })
      await claim(b.agent, codeA).expect(isRefused(409, 'referral.already'))
      await claim(a.agent, codeB).expect(isRefused(400, 'referral.own'))

      const late = await join()
      await parcel(late.agent)
      expect((await me(late.agent)).canClaim).toBe(false)
      await claim(late.agent, codeA).expect(isRefused(409, 'referral.already'))

      await rules({ enabled: false }).expect(200)
      const c = await join(codeA)
      expect(await me(c.agent)).toMatchObject({ referredBy: null, canClaim: false })
      await claim(c.agent, codeA).expect(isRefused(409, 'referral.closed'))
      expect((await request(app.getHttpServer()).get(api('/referrals/check')).query({ code: codeA })).body.valid).toBe(false)
    })

    it('counts each friend once, when their first order is delivered, and gives 2 free deliveries for every 10', async () => {
      const { agent, id } = await join()
      const { code } = await me(agent)
      const friends = []
      for (let n = 0; n < 10; n++) friends.push(await join(code))

      // Booked is not delivered, and a cancelled order counts for nothing.
      const first = await parcel(friends[0]!.agent)
      await move(first.id, 'BOOKED')
      expect(await me(agent)).toMatchObject({ pending: 10, qualified: 0 })
      await move(first.id, 'CANCELLED')
      for (const friend of friends.slice(0, 9)) await deliver(friend.agent)
      await deliver(friends[0]!.agent)
      expect(await me(agent)).toMatchObject({ pending: 1, qualified: 9, rewards: 0, progress: { count: 9, left: 1 }, freeDeliveries: { available: 0 } })

      const last = await deliver(friends[9]!.agent)
      expect(await me(agent)).toMatchObject({ pending: 0, qualified: 10, rewards: 1, progress: { count: 0, needed: 10, left: 10 }, freeDeliveries: { available: 2 } })
      expect(await prisma.referralReward.findMany({ where: { userId: id }, include: { _count: { select: { items: true, freeDeliveries: true } } } })).toMatchObject([{ referrals: 10, deliveries: 2, _count: { items: 10, freeDeliveries: 2 } }])
      expect(await prisma.referral.findUnique({ where: { refereeId: friends[9]!.id } })).toMatchObject({ status: 'QUALIFIED', qualifyingOrderId: last.id })
      await waitFor(() => prisma.notification.findFirst({ where: { userId: id, titleEn: 'Congratulations! You earned 2 free deliveries' } }))
      await waitFor(() => prisma.notification.findFirst({ where: { userId: id, titleEn: 'Referrals 9/10: বন্ধু counts' } }))

      // The next set starts from zero, and friends counting at the same moment are all counted.
      const more = []
      for (let n = 0; n < 10; n++) more.push(await join(code))
      const orders = []
      for (const friend of more) {
        const order = await parcel(friend.agent)
        await move(order.id, 'BOOKED')
        orders.push(order)
      }
      await Promise.all(orders.map(order => move(order.id, 'COMPLETED')))
      expect(await me(agent)).toMatchObject({ qualified: 20, rewards: 2, progress: { count: 0 }, freeDeliveries: { available: 4 } })
    })

    it('follows the rules staff set: when a friend counts, the gift, only once, and a smaller number at once', async () => {
      const { agent, id } = await join()
      const { code } = await me(agent)
      await rules({ qualifyOn: 'booked', referralsNeeded: 2, rewardDeliveries: 1, repeat: false, friendDeliveries: 1, expiryDays: 30 }).expect(200)
      expect((await request(app.getHttpServer()).get(api('/catalog')).expect(200)).body.referral).toMatchObject({ qualifyOn: 'booked', referralsNeeded: 2, friendDeliveries: 1 })

      const one = await join(code)
      const gift = (await me(one.agent)).freeDeliveries
      expect(gift.available).toBe(1)
      expect(Math.round((Date.parse(gift.nextExpiresAt!) - Date.now()) / 86_400_000)).toBe(30)
      const free = await parcel(one.agent)
      expect(free).toMatchObject({ total: 0, deliveryFee: 0, deliveryDiscount: 60, freeDelivery: true })
      await move(free.id, 'BOOKED')
      expect(await me(agent)).toMatchObject({ qualified: 1, progress: { count: 1, needed: 2 } })

      await rules({ qualifyOn: 'signup', referralsNeeded: 2, rewardDeliveries: 1, repeat: false }).expect(200)
      await join(code)
      expect(await me(agent)).toMatchObject({ qualified: 2, rewards: 1, progress: { open: false }, freeDeliveries: { available: 1 } })
      await join(code)
      await join(code)
      expect(await me(agent)).toMatchObject({ qualified: 4, rewards: 1, freeDeliveries: { available: 1 } })

      // Repeating again with fewer friends needed: those already counted earn at once.
      await rules({ referralsNeeded: 1, rewardDeliveries: 3 }).expect(200)
      expect(await me(agent)).toMatchObject({ rewards: 3, freeDeliveries: { available: 7 } })
      await waitFor(() => prisma.notification.findFirst({ where: { userId: id, titleEn: 'You have 6 free deliveries' } }))

      await rules({ referralsNeeded: 0 }).expect(400)
      await rules({ services: [] }).expect(res => expect(res.body.issues[0].code).toBe('referral.services'))
      const history = (await admin.get(api('/admin/audit?action=REFERRAL_SETTINGS_UPDATED')).expect(200)).body.items
      expect(history[0].changes).toEqual(expect.arrayContaining([{ field: 'referralsNeeded', from: 2, to: 1 }, { field: 'repeat', from: false, to: true }]))
    })

    it('uses a free delivery by itself on the next order, one each, and gives it back when that is cancelled', async () => {
      const { agent, id } = await join()
      await give(id)
      const placed = await parcel(agent, { freeDelivery: true })
      expect(placed).toMatchObject({ total: 0, deliveryFee: 0, deliveryDiscount: 60, freeDelivery: true })
      expect(await me(agent)).toMatchObject({ freeDeliveries: { available: 0, used: 1 } })
      // The customer saw a free delivery that is gone: refused, not charged.
      await agent.post(api('/orders/parcel')).send(parcelOf({ freeDelivery: true })).expect(isRefused(409, 'free_delivery.unavailable'))
      expect(await parcel(agent)).toMatchObject({ total: 60, deliveryDiscount: 0, freeDelivery: false })

      await agent.post(api(`/orders/${placed.id}/cancel`)).expect(200).expect(res => expect(res.body.freeDelivery).toBe(false))
      expect(await me(agent)).toMatchObject({ freeDeliveries: { available: 1, used: 0 } })

      // Many orders at once share the one free delivery: exactly one gets it.
      const results = await Promise.all(Array.from({ length: 5 }, () => parcel(agent)))
      expect(results.filter(order => order.freeDelivery)).toHaveLength(1)
      expect(results.map(order => order.total).sort((a, b) => a - b)).toEqual([0, 60, 60, 60, 60])

      // House shifting has no delivery charge, so it never uses one.
      await give(id)
      const vehicle = await prisma.vehicle.findFirstOrThrow({ where: { isActive: true } })
      const shifting = await agent.post(api('/orders/shifting')).send({ loadingArea: 'A', unloadingArea: 'B', schedule, vehicleId: vehicle.id, labourers: 1, loadingFloor: 1, unloadingFloor: 1 }).expect(201)
      expect(shifting.body).toMatchObject({ total: 220, freeDelivery: false })
      expect((await me(agent)).freeDeliveries.available).toBe(1)
    })

    it('takes the one that expires first, never an expired one, within the limit and the services staff chose', async () => {
      const { agent, id } = await join()
      const day = 86_400_000
      await prisma.freeDelivery.createMany({
        data: [
          { id: `${id}-never`, userId: id, source: 'STAFF' },
          { id: `${id}-late`, userId: id, source: 'STAFF', expiresAt: new Date(Date.now() + 20 * day) },
          { id: `${id}-soon`, userId: id, source: 'STAFF', expiresAt: new Date(Date.now() + 2 * 3_600_000) },
          { id: `${id}-gone`, userId: id, source: 'STAFF', expiresAt: new Date(Date.now() - 2 * 3_600_000) },
        ],
      })
      expect((await me(agent)).freeDeliveries.available).toBe(3)
      await rules({ maxDiscount: 50 }).expect(200)
      const capped = await parcel(agent)
      expect(capped).toMatchObject({ total: 10, deliveryFee: 10, deliveryDiscount: 50 })
      expect((await prisma.freeDelivery.findUniqueOrThrow({ where: { orderId: capped.id } })).id).toBe(`${id}-soon`)
      await rules({ services: ['bazar'] }).expect(200)
      expect(await parcel(agent)).toMatchObject({ total: 60, freeDelivery: false })
      // The program off: free deliveries already earned still work.
      await rules({ enabled: false }).expect(200)
      expect(await parcel(agent)).toMatchObject({ total: 0, freeDelivery: true })
      const seen = (await admin.get(api(`/admin/customers/${id}/referral`)).expect(200)).body
      expect(seen.freeDeliveries.map((free: { state: string }) => free.state).sort()).toEqual(['available', 'expired', 'used', 'used'])
    })

    it('keeps the waiver through a quote, worked out again from the charge staff set', async () => {
      const { agent, id, mobile: contactMobile } = await join()
      await give(id)
      const place = async () =>
        (await agent.post(api('/orders/bazar')).send({ address: 'বাসা ১', contactMobile, schedule, items: [{ name: 'চাল', quantity: '5 কেজি' }] }).expect(201)).body as OrderDetail
      const order = await place()
      expect(order).toMatchObject({ serviceFee: 150, deliveryFee: 0, deliveryDiscount: 80, total: 150, freeDelivery: true })
      const quote = async (of: OrderDetail, deliveryFee?: number) =>
        (await admin.put(api(`/admin/orders/${of.id}/quote`)).send({ items: [{ id: of.items[0]!.id, name: 'চাল', quantity: '5 কেজি', price: 400 }], deliveryFee }).expect(200)).body as OrderDetail
      expect(await quote(order)).toMatchObject({ total: 550, deliveryFee: 0, deliveryDiscount: 80 })
      expect(await quote(order, 200)).toMatchObject({ total: 550, deliveryFee: 0, deliveryDiscount: 200 })
      const bill = await waitFor(() => prisma.notification.findFirst({ where: { userId: id, type: 'ORDER_BILL' } }))
      expect(bill.bodyEn).toContain('free delivery')
      await rules({ maxDiscount: 90 }).expect(200)
      const capped = await quote(order, 200)
      expect(capped).toMatchObject({ total: 660, deliveryFee: 110, deliveryDiscount: 90 })
      await agent.post(api(`/orders/${order.id}/confirm`)).send({ total: 660, quoteVersion: capped.quoteVersion }).expect(200).expect(res => expect(res.body).toMatchObject({ status: 'BOOKED', freeDelivery: true }))
      const history = (await admin.get(api(`/admin/orders/${order.id}/history`)).expect(200)).body as { changes: object[] }[]
      expect(history.flatMap(entry => entry.changes)).toEqual(expect.arrayContaining([{ field: 'deliveryFee', from: 80, to: 200 }, { field: 'deliveryDiscount', from: 200, to: 90 }]))

      // Staff charge nothing for delivery: once booked, the free delivery is the customer's again.
      await give(id)
      const near = await place()
      const waived = await quote(near, 0)
      expect(waived).toMatchObject({ total: 550, deliveryDiscount: 0, freeDelivery: true })
      await agent.post(api(`/orders/${near.id}/confirm`)).send({ total: 550, quoteVersion: waived.quoteVersion }).expect(200)
      expect((await me(agent)).freeDeliveries).toMatchObject({ available: 1, used: 1 })
    })

    it('takes an LPG bill with the free delivery, and from older apps the bill without it', async () => {
      const { agent, id, mobile: contactMobile } = await join()
      const gas = (await admin.post(api('/admin/products')).send({ service: 'lpg', nameBn: 'রেফার গ্যাস', lpgKind: 'GAS', variants: [{ variety: '12 kg', price: 1000 }] }).expect(201)).body as ProductDto
      const send = (total: number, extra: object = {}) =>
        agent.post(api('/orders/lpg')).send({ address: 'বাসা ১', contactMobile, schedule, total, items: [{ productId: gas.id, variety: '12 kg', count: 1 }], ...extra })
      await give(id, 2)
      await send(1080, { freeDelivery: true }).expect(isRefused(409, 'lpg.price_changed'))
      await send(999).expect(isRefused(409, 'lpg.price_changed'))
      expect((await me(agent)).freeDeliveries.available).toBe(2)
      expect((await send(1000, { freeDelivery: true }).expect(201)).body).toMatchObject({ total: 1000, deliveryDiscount: 80 })
      expect((await send(1080).expect(201)).body).toMatchObject({ total: 1000, deliveryFee: 0, deliveryDiscount: 80 })
      await send(1000, { freeDelivery: true }).expect(isRefused(409, 'free_delivery.unavailable'))
      await send(1000).expect(isRefused(409, 'lpg.price_changed'))
      expect((await send(1080).expect(201)).body).toMatchObject({ total: 1080, freeDelivery: false })
      await prisma.product.delete({ where: { id: gas.id } })
    })

    it('shows staff who brought whom, and lets them give and take back free deliveries with the permission', async () => {
      const inviter = await join(undefined, 'Shirin Akter')
      const { code } = await me(inviter.agent)
      const friend = await join(code, 'Masud Rana')
      const waiting = await join(code, 'Liton Das')
      const order = await deliver(friend.agent)

      const list = (query: object) => admin.get(api('/admin/referrals')).query(query).expect(200)
      expect((await list({ referrerId: inviter.id })).body).toMatchObject({ total: 2, items: [{ referee: { name: 'Liton Das' }, status: 'PENDING', order: null }, { referee: { mobile: friend.mobile }, status: 'QUALIFIED', order: { code: order.code }, rewarded: false }] })
      expect((await list({ q: code.toLowerCase() })).body.total).toBe(2)
      expect((await list({ q: 'masud' })).body.total).toBe(1)
      expect((await list({ q: inviter.mobile, status: 'PENDING' })).body.items.map((item: { referee: { id: string } }) => item.referee.id)).toEqual([waiting.id])
      const stats = (await admin.get(api('/admin/referrals/stats')).query({ referrerId: inviter.id }).expect(200)).body
      expect(stats).toMatchObject({ total: 2, byStatus: { PENDING: 1, QUALIFIED: 1 } })
      expect(stats.topReferrers[0].qualified).toBe(20)
      expect(stats.topReferrers).toHaveLength(3)
      expect(stats.waived).toBeGreaterThan(0)

      const given = (await admin.post(api(`/admin/customers/${inviter.id}/free-deliveries`)).send({ count: 2, note: 'দেরির জন্য' }).expect(200)).body
      expect(given).toMatchObject({ code, pending: 1, qualified: 1, available: 2, freeDeliveries: [{ source: 'STAFF', grantedBy: 'Admin', note: 'দেরির জন্য', state: 'available' }, {}] })
      await parcel(inviter.agent)
      const after = (await admin.get(api(`/admin/customers/${inviter.id}/referral`)).expect(200)).body.freeDeliveries as { id: string; state: string }[]
      const used = after.find(free => free.state === 'used')!
      const unused = after.find(free => free.state === 'available')!
      await admin.delete(api(`/admin/free-deliveries/${used.id}`)).expect(isRefused(409, 'free_delivery.used'))
      await admin.delete(api(`/admin/free-deliveries/${unused.id}`)).expect(204)
      await admin.delete(api(`/admin/free-deliveries/${unused.id}`)).expect(404)
      const history = (await admin.get(api('/admin/audit')).query({ customerId: inviter.id, entityType: 'REFERRAL' }).expect(200)).body.items.map((entry: { action: string }) => entry.action)
      expect(history).toEqual(['FREE_DELIVERY_REVOKED', 'FREE_DELIVERY_GRANTED', 'REFERRAL_QUALIFIED', 'REFERRAL_JOINED', 'REFERRAL_JOINED'])

      // An operator sees customers but not the program, and gives nothing.
      await admin.post(api('/admin/staff')).send({ name: 'Ref Op', mobile: '01912000077', password: 'operator1', roleId: ROLE_ID.OPERATOR }).expect(201)
      const operator = request.agent(app.getHttpServer())
      await operator.post(api('/admin/auth/login')).send({ mobile: '01912000077', password: 'operator1' }).expect(200)
      await operator.get(api('/admin/referrals')).expect(403)
      await operator.put(api('/admin/referrals/settings')).send(DEFAULT_REFERRAL_PROGRAM).expect(403)
      await operator.get(api(`/admin/customers/${inviter.id}/referral`)).expect(200)
      await operator.post(api(`/admin/customers/${inviter.id}/free-deliveries`)).send({ count: 1 }).expect(403)
      await inviter.agent.get(api('/admin/referrals')).expect(401)
    })

    it('forgets what is unused when the account is deleted, and keeps what already counted', async () => {
      const inviter = await join()
      const { code } = await me(inviter.agent)
      const counted = await join(code, 'Gone Soon')
      const waiting = await join(code)
      await deliver(counted.agent)
      await give(counted.id)
      await counted.agent.delete(api('/me')).expect(204)
      await waiting.agent.delete(api('/me')).expect(204)
      expect(await me(inviter.agent)).toMatchObject({ pending: 0, qualified: 1 })
      expect((await inviter.agent.get(api('/referrals/me/friends')).expect(200)).body.items).toMatchObject([{ name: '—', status: 'QUALIFIED' }])
      expect(await prisma.freeDelivery.count({ where: { userId: counted.id } })).toBe(0)
      await admin.post(api(`/admin/customers/${counted.id}/free-deliveries`)).send({ count: 1 }).expect(404)
      // A deleted customer's code invites nobody.
      await inviter.agent.delete(api('/me')).expect(204)
      expect((await request(app.getHttpServer()).get(api('/referrals/check')).query({ code })).body.valid).toBe(false)
    })

    it('has the database itself refuse a row that makes no sense', async () => {
      const a = await join()
      const b = await join()
      const order = await parcel(a.agent)
      await expect(prisma.referral.create({ data: { referrerId: a.id, refereeId: a.id, code: 'AAAAAA' } })).rejects.toThrow()
      await expect(prisma.referral.create({ data: { referrerId: a.id, refereeId: b.id, code: 'AAAAAA', status: 'QUALIFIED' } })).rejects.toThrow()
      await expect(prisma.referral.create({ data: { referrerId: a.id, refereeId: b.id, code: 'AAAAAA', qualifyingOrderId: order.id } })).rejects.toThrow()
      await expect(prisma.freeDelivery.create({ data: { userId: a.id, source: 'STAFF', orderId: order.id } })).rejects.toThrow()
      await expect(prisma.freeDelivery.create({ data: { userId: a.id, source: 'REFERRAL_REWARD' } })).rejects.toThrow()
      await expect(prisma.order.update({ where: { id: order.id }, data: { deliveryDiscount: -1 } })).rejects.toThrow()
    })
  })
})
