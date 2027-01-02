import { describe, expect, it } from 'vitest'

import { isoDateInBd, normalizeMobile } from '../format'
import { pickIssueCode } from '../messages'
import { adminNextStatuses, isAwaitingPrice } from '../enums'
import { joinAddress, toGeoPoint } from '../geo'
import { loginSchema, signupSchema } from './auth'
import { customerLocationSchema, geoPointSchema, reverseGeocodeQuerySchema } from './locations'
import { deliveryOptionSchema, updateDeliveryOptionSchema } from './admin'
import { offerSchema, updateOfferSchema } from './offers'
import {
  confirmOrderSchema,
  createBazarOrderSchema,
  createMedicineOrderSchema,
  createParcelOrderSchema,
  createShiftingOrderSchema,
  FORM_ERROR_PRIORITY,
  quoteOrderSchema,
  shiftingQuoteSchema,
} from './orders'
import { listProductsQuerySchema, productSchema, productSearchQuerySchema, updateProductSchema } from './products'
import { deviceRemoveSchema, deviceTokenSchema, isPushEndpoint, pushSubscriptionSchema } from './push'

const today = isoDateInBd()
const schedule = { date: today, time: '09:30' }
const codes = (result: { success: boolean; error?: { issues: { message: string }[] } }) => result.error?.issues.map(issue => issue.message) ?? []
/** App versions before 1.0.8 still send a map pin with an address. */
const pin = { lat: 23.807, lng: 90.368 }

describe('mobile numbers', () => {
  it('normalises +880, spaces and Bengali digits', () => {
    expect(normalizeMobile('+880 1712-345678')).toBe('01712345678')
    expect(normalizeMobile('০১৭১২৩৪৫৬৭৮')).toBe('01712345678')
    expect(normalizeMobile('8801812345678')).toBe('01812345678')
    expect(normalizeMobile('1912345678')).toBe('01912345678')
  })

  it('stores the normalised number', () => {
    expect(loginSchema.parse({ mobile: '+8801712345678', password: 'x' }).mobile).toBe('01712345678')
  })

  it('accepts every operator prefix, 013 to 019', () => {
    for (const prefix of ['013', '014', '015', '016', '017', '018', '019']) expect(loginSchema.safeParse({ mobile: `${prefix}12345678` }).success).toBe(true)
  })

  it('rejects numbers that are not Bangladeshi mobiles', () => {
    for (const mobile of ['0123', '01212345678', '01112345678', '0171234567', '017123456789', '+8811712345678', '01712abc678', '1212345678'])
      expect(codes(loginSchema.safeParse({ mobile }))).toContain('mobile.invalid')
  })
})

describe('login', () => {
  it('needs only the mobile number (the password is up to the super admin)', () => {
    expect(loginSchema.parse({ mobile: '01712345678' })).toEqual({ mobile: '01712345678' })
    expect(pickIssueCode(codes(loginSchema.safeParse({ mobile: '01712345678', password: '' })), FORM_ERROR_PRIORITY.login)).toBe('password.required')
  })
})

describe('signup', () => {
  it('reports missing fields with the sketch message first', () => {
    const result = signupSchema.safeParse({ name: '', mobile: '', password: '' })
    expect(pickIssueCode(codes(result), FORM_ERROR_PRIORITY.signup)).toBe('auth.signup')
  })

  const location = { address: 'Mirpur 10, Dhaka', ...pin }

  it('requires 6+ character passwords', () => {
    const result = signupSchema.safeParse({ name: 'Rahim', mobile: '01712345678', location, password: '123' })
    expect(pickIssueCode(codes(result), FORM_ERROR_PRIORITY.signup)).toBe('password.short')
  })

  it('requires the location text; the map pin is optional', () => {
    const signup = { name: 'Rahim', mobile: '01712345678', password: 'secret12' }
    expect(pickIssueCode(codes(signupSchema.safeParse(signup)), FORM_ERROR_PRIORITY.signup)).toBe('location.address')
    expect(pickIssueCode(codes(signupSchema.safeParse({ ...signup, location: { address: '  ' } })), FORM_ERROR_PRIORITY.signup)).toBe('location.address')
    expect(signupSchema.parse({ ...signup, location: { address: 'Mirpur 10' } }).location).toEqual({ address: 'Mirpur 10' })
    expect(signupSchema.parse({ ...signup, location }).location).toEqual(location)
  })

  it('accepts no password (the mobile number becomes it while the switch is off)', () => {
    expect(signupSchema.safeParse({ name: 'Rahim', mobile: '01712345678', location }).success).toBe(true)
  })
})

describe('bazar order', () => {
  const valid = { address: 'House 1, Mirpur', addressPin: pin, contactMobile: '01712345678', schedule, items: [{ name: 'আলু', quantity: '1 কেজি' }] }

  it('accepts a minimal order', () => {
    expect(createBazarOrderSchema.safeParse(valid).success).toBe(true)
  })

  it('reports an incomplete row before missing details', () => {
    const result = createBazarOrderSchema.safeParse({ ...valid, address: '', items: [{ name: 'আলু', quantity: '' }] })
    expect(pickIssueCode(codes(result), FORM_ERROR_PRIORITY.bazar)).toBe('bazar.rows')
  })

  it('requires at least one row', () => {
    const result = createBazarOrderSchema.safeParse({ ...valid, items: [] })
    expect(pickIssueCode(codes(result), FORM_ERROR_PRIORITY.bazar)).toBe('bazar.details')
  })

  it('takes an optional map pin for the address, and checks it', () => {
    expect(createBazarOrderSchema.parse(valid).addressPin).toEqual(pin)
    expect(createBazarOrderSchema.parse({ ...valid, addressPin: undefined }).addressPin).toBeUndefined()
    expect(codes(createBazarOrderSchema.safeParse({ ...valid, addressPin: { lat: 123, lng: 90.4 } }))).toContain('field.invalid')
  })

  it('requires a schedule that is not in the past', () => {
    expect(pickIssueCode(codes(createBazarOrderSchema.safeParse({ ...valid, schedule: { date: '', time: '' } })), FORM_ERROR_PRIORITY.bazar)).toBe('schedule.required')
    expect(pickIssueCode(codes(createBazarOrderSchema.safeParse({ ...valid, schedule: { date: '2000-01-01', time: '09:00' } })), FORM_ERROR_PRIORITY.bazar)).toBe(
      'schedule.past',
    )
  })

  it('takes a delivery type, and may leave out the schedule (an এখনই type; the API checks which)', () => {
    const asap = createBazarOrderSchema.parse({ ...valid, deliveryOptionId: 'delivery_bazar_emergency', schedule: undefined })
    expect(asap.deliveryOptionId).toBe('delivery_bazar_emergency')
    expect(asap.schedule).toBeUndefined()
    expect(createBazarOrderSchema.safeParse({ ...valid, deliveryOptionId: '' }).success).toBe(false)
    expect(createMedicineOrderSchema.safeParse({ address: 'House 1', contactMobile: '01712345678', items: [], prescriptionUploadId: 'upl_1', deliveryOptionId: 'x' }).success).toBe(true)
  })

  it('names the product a row was picked from, never a price', () => {
    const picked = createBazarOrderSchema.parse({ ...valid, items: [{ name: 'রুই মাছ', quantity: '1 কেজি', productId: 'prod_rui', price: 350 }] })
    expect(picked.items[0]).toEqual({ name: 'রুই মাছ', quantity: '1 কেজি', productId: 'prod_rui' })
    expect(createBazarOrderSchema.safeParse({ ...valid, items: [{ name: 'রুই মাছ', quantity: '1 কেজি', productId: '' }] }).success).toBe(false)
  })

  it('needs 10 kg in all on a wholesale list, counting only what is written in a weight', () => {
    const list = (wholesale: boolean | undefined, ...quantities: string[]) =>
      codes(createBazarOrderSchema.safeParse({ ...valid, wholesale, items: quantities.map(quantity => ({ name: 'আলু', quantity })) }))
    expect(list(true, '6 কেজি', '৪ কেজি')).toEqual([])
    expect(list(true, '১ মণ')).toEqual([])
    expect(list(true, '10 কেজি', '2 হালি')).toEqual([])
    expect(list(true, '9 কেজি')).toEqual(['bazar.wholesale_min'])
    expect(list(true, '10')).toEqual(['bazar.wholesale_min'])
    expect(list(true, '10 হালি')).toEqual(['bazar.wholesale_min'])
    // Retail, and an app that doesn't know the choice, order as little as they like.
    expect(list(false, '1 কেজি')).toEqual([])
    expect(list(undefined, '1 কেজি')).toEqual([])
  })

  it('reports the wholesale minimum after the rows and the details, before the mobile and the schedule', () => {
    const report = (patch: object) => pickIssueCode(codes(createBazarOrderSchema.safeParse({ ...valid, wholesale: true, ...patch })), FORM_ERROR_PRIORITY.bazar)
    expect(report({ items: [{ name: 'আলু', quantity: '' }] })).toBe('bazar.rows')
    expect(report({ items: [] })).toBe('bazar.details')
    expect(report({ address: '' })).toBe('bazar.details')
    expect(report({ contactMobile: '123', schedule: { date: '', time: '' } })).toBe('bazar.wholesale_min')
    // A body of the wrong shape is refused, not a crash.
    expect(createBazarOrderSchema.safeParse({ wholesale: true, items: [null, 3] }).success).toBe(false)
    expect(createBazarOrderSchema.safeParse({ ...valid, wholesale: true, items: [{ name: 'আলু', quantity: 10 }] }).success).toBe(false)
    expect(createBazarOrderSchema.safeParse({ wholesale: true }).success).toBe(false)
    expect(createBazarOrderSchema.safeParse(null).success).toBe(false)
  })
})

describe('delivery types', () => {
  const valid = { service: 'bazar', nameBn: 'ইমার্জেন্সি', nameEn: 'Emergency', fee: 200, asap: true }

  it('needs both names and a whole, non-negative charge, for bazar or medicine', () => {
    expect(deliveryOptionSchema.parse(valid)).toMatchObject({ isActive: true, sortOrder: 0 })
    expect(codes(deliveryOptionSchema.safeParse({ ...valid, nameEn: ' ' }))).toContain('delivery.name')
    expect(codes(deliveryOptionSchema.safeParse({ ...valid, fee: -1 }))).toContain('field.invalid')
    expect(codes(deliveryOptionSchema.safeParse({ ...valid, fee: 1.5 }))).toContain('field.invalid')
    expect(deliveryOptionSchema.safeParse({ ...valid, service: 'parcel' }).success).toBe(false)
  })

  it('keeps its service on an update', () => {
    expect(updateDeliveryOptionSchema.parse({ service: 'medicine', fee: 90 })).toEqual({ fee: 90 })
  })
})

describe('products', () => {
  it('needs the Bangla name; everything else is optional', () => {
    expect(productSchema.parse({ service: 'bazar', nameBn: ' আলু ' })).toMatchObject({ nameBn: 'আলু', isActive: true, sortOrder: 0 })
    expect(codes(productSchema.safeParse({ service: 'bazar', nameBn: '' }))).toContain('product.name')
    expect(productSchema.safeParse({ service: 'shifting', nameBn: 'আলু' }).success).toBe(false)
    expect(updateProductSchema.parse({ service: 'medicine', company: 'Beximco' })).toEqual({ company: 'Beximco' })
  })

  it('searches with the words trimmed, and lists by service', () => {
    expect(productSearchQuerySchema.parse({ service: 'medicine', q: ' nap ' }).q).toBe('nap')
    expect(productSearchQuerySchema.safeParse({ service: 'medicine', q: '  ' }).success).toBe(false)
    expect(listProductsQuerySchema.parse({ service: 'bazar', active: 'true' })).toMatchObject({ service: 'bazar', active: 'true', page: 1, limit: 25 })
  })

  it('puts a bazar product in a Home category, or takes it out with null; an edit without it leaves it alone', () => {
    expect(productSchema.parse({ service: 'bazar', nameBn: 'রুই মাছ', homeCategoryId: 'home_cat_fish' }).homeCategoryId).toBe('home_cat_fish')
    expect(productSchema.parse({ service: 'bazar', nameBn: 'রুই মাছ' })).not.toHaveProperty('homeCategoryId')
    expect(updateProductSchema.parse({ homeCategoryId: null })).toEqual({ homeCategoryId: null })
    expect(updateProductSchema.parse({ quantity: '1 কেজি' })).toEqual({ quantity: '1 কেজি' })
    expect(codes(updateProductSchema.safeParse({ homeCategoryId: '' }))).toContain('field.invalid')
    expect(listProductsQuerySchema.parse({ category: 'none' })).toMatchObject({ category: 'none', page: 1 })
  })

  it('takes varieties with whole, non-negative prices (null for none); an edit without them leaves them alone', () => {
    const rui = { service: 'bazar', nameBn: 'রুই মাছ', quantity: '1 কেজি' } as const
    expect(productSchema.parse({ ...rui, variants: [{ variety: ' পুকুরের ', price: 345 }, { variety: 'নদীর', price: null }, { price: 300 }] }).variants).toEqual([
      { variety: 'পুকুরের', price: 345 },
      { variety: 'নদীর', price: null },
      { price: 300 },
    ])
    expect(productSchema.parse(rui)).not.toHaveProperty('variants')
    expect(updateProductSchema.parse({ variants: [] })).toEqual({ variants: [] })
    // The service turns down a medicine product's varieties; the schema doesn't know the service on an edit.
    expect(productSchema.safeParse({ service: 'medicine', nameBn: 'নাপা', variants: [{ variety: 'ট্যাবলেট' }] }).success).toBe(true)
    // A পাইকারি price beside the খুচরা one, or alone; never 0.
    expect(productSchema.parse({ ...rui, variants: [{ price: 80, wholesalePrice: 65 }] }).variants).toEqual([{ price: 80, wholesalePrice: 65 }])
    expect(productSchema.safeParse({ ...rui, variants: [{ wholesalePrice: 65 }] }).success).toBe(true)
    for (const wholesalePrice of [0, -1, 1.5, '65']) expect(codes(productSchema.safeParse({ ...rui, variants: [{ price: 80, wholesalePrice }] }))).toContain('field.invalid')
    expect(codes(productSchema.safeParse({ ...rui, variants: [{ wholesalePrice: null }] }))).toContain('field.invalid')
    for (const price of [-1, 1.5, '345']) expect(codes(productSchema.safeParse({ ...rui, variants: [{ variety: 'পুকুরের', price }] }))).toContain('field.invalid')
  })

  it('needs a variety or a price in every row, each variety once, and at most 12', () => {
    const rui = { service: 'bazar', nameBn: 'রুই মাছ' } as const
    expect(codes(productSchema.safeParse({ ...rui, variants: [{ variety: '  ', price: null }] }))).toContain('field.invalid')
    expect(codes(productSchema.safeParse({ ...rui, variants: [{}] }))).toContain('field.invalid')
    expect(codes(productSchema.safeParse({ ...rui, variants: [{ variety: 'নদীর', price: 480 }, { variety: ' নদীর', price: 500 }] }))).toContain('product.variety_twice')
    expect(codes(productSchema.safeParse({ ...rui, variants: [{ price: 300 }, { variety: '', price: 320 }] }))).toContain('product.variety_twice')
    const many = Array.from({ length: 13 }, (_, i) => ({ variety: `জাত ${i}`, price: i }))
    expect(codes(productSchema.safeParse({ ...rui, variants: many }))).toContain('field.invalid')
    expect(productSchema.safeParse({ ...rui, variants: many.slice(0, 12) }).success).toBe(true)
  })
})

describe('medicine order', () => {
  const base = { address: 'House 1', addressPin: pin, contactMobile: '01712345678', schedule, items: [] }

  it('needs a prescription or a medicine row', () => {
    expect(pickIssueCode(codes(createMedicineOrderSchema.safeParse(base)), FORM_ERROR_PRIORITY.medicine)).toBe('medicine.details')
    expect(createMedicineOrderSchema.safeParse({ ...base, prescriptionUploadId: 'upl_1' }).success).toBe(true)
  })

  it('reports the prescription rule even when the schedule is also missing', () => {
    const result = createMedicineOrderSchema.safeParse({ ...base, schedule: { date: '', time: '' } })
    expect(pickIssueCode(codes(result), FORM_ERROR_PRIORITY.medicine)).toBe('medicine.details')
  })

  it('requires all four columns, and no price', () => {
    const result = createMedicineOrderSchema.safeParse({ ...base, items: [{ name: 'Napa', quantity: '1', company: 'Beximco', category: '' }] })
    expect(pickIssueCode(codes(result), FORM_ERROR_PRIORITY.medicine)).toBe('medicine.rows')
    const parsed = createMedicineOrderSchema.parse({ ...base, items: [{ name: 'Napa', quantity: '1', company: 'Beximco', category: 'জ্বর', price: 5 }] })
    expect(parsed.items[0]).not.toHaveProperty('price')
  })
})

describe('quotes', () => {
  it('drops any price a customer sends with a bazar line', () => {
    const parsed = createBazarOrderSchema.parse({ address: 'House 1', addressPin: pin, contactMobile: '01712345678', schedule, items: [{ name: 'আলু', quantity: '1 কেজি', price: 1 }] })
    expect(parsed.items[0]).toEqual({ name: 'আলু', quantity: '1 কেজি' })
  })

  it('needs a name, quantity and price on every quoted line', () => {
    expect(quoteOrderSchema.safeParse({ items: [{ id: 'a', name: 'আলু', quantity: '1 কেজি', price: 60 }, { name: 'ডিম', quantity: '12', price: 150 }] }).success).toBe(true)
    expect(pickIssueCode(codes(quoteOrderSchema.safeParse({ items: [{ id: 'a', name: 'আলু', quantity: '1 কেজি' }] })), FORM_ERROR_PRIORITY.quote)).toBe('quote.items')
    expect(pickIssueCode(codes(quoteOrderSchema.safeParse({ items: [] })), FORM_ERROR_PRIORITY.quote)).toBe('quote.items')
  })

  it('lets staff set the shopping fee and delivery charge, or leave them as they are', () => {
    const items = [{ name: 'আলু', quantity: '1 কেজি', price: 60 }]
    expect(quoteOrderSchema.parse({ items, serviceFee: 0, deliveryFee: 120 })).toMatchObject({ serviceFee: 0, deliveryFee: 120 })
    expect(quoteOrderSchema.parse({ items })).not.toHaveProperty('deliveryFee')
    expect(pickIssueCode(codes(quoteOrderSchema.safeParse({ items, deliveryFee: -5 })), FORM_ERROR_PRIORITY.quote)).toBe('quote.fees')
    // A blank box in the editor is sent as null: an error, not "keep the old fee".
    expect(pickIssueCode(codes(quoteOrderSchema.safeParse({ items, serviceFee: null })), FORM_ERROR_PRIORITY.quote)).toBe('quote.fees')
    expect(pickIssueCode(codes(quoteOrderSchema.safeParse({ items: [], deliveryFee: -5 })), FORM_ERROR_PRIORITY.quote)).toBe('quote.items')
  })

  it('confirms the exact quote the customer saw', () => {
    expect(confirmOrderSchema.safeParse({ total: 880, quoteVersion: 2 }).success).toBe(true)
    expect(confirmOrderSchema.safeParse({ total: 880 }).success).toBe(false)
    expect(confirmOrderSchema.safeParse({ total: -1, quoteVersion: 1 }).success).toBe(false)
  })

  it('needs a valid vehicle rent in a shifting quote', () => {
    expect(shiftingQuoteSchema.parse({ vehicleRate: 1500, note: 'মিরপুর থেকে উত্তরা' })).toEqual({ vehicleRate: 1500, note: 'মিরপুর থেকে উত্তরা' })
    expect(pickIssueCode(codes(shiftingQuoteSchema.safeParse({})), FORM_ERROR_PRIORITY.shiftingQuote)).toBe('quote.vehicle')
    expect(pickIssueCode(codes(shiftingQuoteSchema.safeParse({ vehicleRate: -1 })), FORM_ERROR_PRIORITY.shiftingQuote)).toBe('quote.vehicle')
    expect(pickIssueCode(codes(shiftingQuoteSchema.safeParse({ vehicleRate: 12.5 })), FORM_ERROR_PRIORITY.shiftingQuote)).toBe('quote.vehicle')
  })

  it('lets staff leave PENDING only through a quote for bazar, medicine and shifting', () => {
    expect(adminNextStatuses('bazar', 'PENDING')).toEqual(['CANCELLED'])
    expect(adminNextStatuses('medicine', 'QUOTED')).toEqual(['CANCELLED'])
    expect(adminNextStatuses('shifting', 'PENDING')).toEqual(['CANCELLED'])
    expect(adminNextStatuses('parcel', 'PENDING')).toEqual(['BOOKED', 'CANCELLED'])
    expect(adminNextStatuses('bazar', 'BOOKED')).toContain('IN_PROGRESS')
    expect(isAwaitingPrice('bazar', 'PENDING')).toBe(true)
    expect(isAwaitingPrice('shifting', 'PENDING')).toBe(true)
    expect(isAwaitingPrice('shifting', 'QUOTED')).toBe(false)
    expect(isAwaitingPrice('parcel', 'PENDING')).toBe(false)
  })
})

describe('offers', () => {
  const offer = { titleBn: 'সবজিতে ১০% ছাড়', startsOn: today, endsOn: today }

  it('needs a Bangla title and dates in order', () => {
    expect(offerSchema.safeParse(offer).success).toBe(true)
    expect(pickIssueCode(codes(offerSchema.safeParse({ ...offer, titleBn: ' ' })), FORM_ERROR_PRIORITY.offer)).toBe('offer.title')
    expect(pickIssueCode(codes(offerSchema.safeParse({ ...offer, endsOn: '2000-01-01' })), FORM_ERROR_PRIORITY.offer)).toBe('offer.dates')
    expect(pickIssueCode(codes(offerSchema.safeParse({ ...offer, startsOn: 'tomorrow' })), FORM_ERROR_PRIORITY.offer)).toBe('offer.dates')
  })

  it('updates any subset, still checking dates given together', () => {
    expect(updateOfferSchema.parse({ isActive: false })).toEqual({ isActive: false })
    expect(updateOfferSchema.safeParse({ startsOn: '2026-10-10', endsOn: '2026-10-01' }).success).toBe(false)
  })
})

describe('push subscriptions', () => {
  const keys = { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' }

  it("accepts the browsers' push services", () => {
    for (const endpoint of [
      'https://fcm.googleapis.com/fcm/send/abc:APA91b',
      'https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
      'https://web.push.apple.com/QGuQyavXutnMH',
      'https://wns2-par02p.notify.windows.com/w/?token=BQYAAA',
    ]) {
      expect(pushSubscriptionSchema.safeParse({ endpoint, keys, lang: 'en' }).success).toBe(true)
    }
    expect(pushSubscriptionSchema.parse({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys }).lang).toBe('bn')
  })

  it('refuses any other address, so the server never posts to an internal one', () => {
    for (const endpoint of [
      'http://fcm.googleapis.com/fcm/send/x',
      'https://localhost/push',
      'https://169.254.169.254/latest/meta-data',
      'https://fcm.googleapis.com.evil.example/x',
      'https://evilgoogleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'https://user:pass@fcm.googleapis.com/x',
      'not a url',
    ]) {
      expect(codes(pushSubscriptionSchema.safeParse({ endpoint, keys }))).toContain('push.endpoint')
    }
    expect(isPushEndpoint('https://FCM.GOOGLEAPIS.COM/fcm/send/x')).toBe(true)
  })

  it('needs base64url keys', () => {
    expect(codes(pushSubscriptionSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'not base64!', auth: keys.auth } }))).toContain('push.endpoint')
  })
})

describe('app phones (FCM tokens)', () => {
  const token = 'dGVzdA:APA91bH' + 'x'.repeat(140)

  it('takes the token, the platform and the language (Bangla unless told otherwise)', () => {
    expect(deviceTokenSchema.parse({ token, platform: 'android' })).toEqual({ token, platform: 'android', lang: 'bn' })
    expect(deviceTokenSchema.parse({ token: ` ${token} `, platform: 'ios', lang: 'en', appVersion: '1.0.0+1' })).toEqual({ token, platform: 'ios', lang: 'en', appVersion: '1.0.0+1' })
  })

  it('refuses an empty token, an unknown platform or a token that is far too long', () => {
    expect(deviceTokenSchema.safeParse({ token: '  ', platform: 'android' }).success).toBe(false)
    expect(deviceTokenSchema.safeParse({ token, platform: 'web' }).success).toBe(false)
    expect(deviceTokenSchema.safeParse({ token: 'x'.repeat(4097), platform: 'android' }).success).toBe(false)
    expect(deviceRemoveSchema.parse({ token })).toEqual({ token })
  })
})

describe('parcel order', () => {
  const order = { product: 'Bag', pickupAddress: 'Mirpur 10', dropoffAddress: 'Uttara', receiverMobile: '01712345678', schedule }

  it('takes an optional pin for each address', () => {
    const uttara = { lat: 23.876, lng: 90.38 }
    const parsed = createParcelOrderSchema.parse({ ...order, pickupPin: pin, dropoffPin: uttara })
    expect(parsed).toMatchObject({ pickupPin: pin, dropoffPin: uttara })
    expect(createParcelOrderSchema.parse({ ...order, pickupPin: pin }).dropoffPin).toBeUndefined()
    expect(createParcelOrderSchema.safeParse(order).success).toBe(true)
  })

  it('reports missing details', () => {
    expect(pickIssueCode(codes(createParcelOrderSchema.safeParse({ ...order, product: '' })), FORM_ERROR_PRIORITY.parcel)).toBe('parcel.details')
  })
})

describe('shifting order', () => {
  it('takes the pins as optional', () => {
    const order = { loadingArea: 'Mirpur 10', unloadingArea: 'Uttara', schedule, vehicleId: 'v1', labourers: 1, loadingFloor: 1, unloadingFloor: 1 }
    expect(createShiftingOrderSchema.safeParse(order).success).toBe(true)
    expect(createShiftingOrderSchema.parse({ ...order, loadingPin: pin, unloadingPin: pin })).toMatchObject({ loadingPin: pin, unloadingPin: pin })
    expect(pickIssueCode(codes(createShiftingOrderSchema.safeParse({ ...order, loadingArea: '' })), FORM_ERROR_PRIORITY.shifting)).toBe('shifting.areas')
  })
})

describe('customer location', () => {
  const home = { address: 'Mirpur 10, Dhaka', details: '  House 1, Road 2  ', ...pin }

  it('accepts the address, optional details and a pin', () => {
    expect(customerLocationSchema.parse(home)).toEqual({ ...home, details: 'House 1, Road 2' })
    expect(customerLocationSchema.parse({ ...home, details: undefined }).details).toBeUndefined()
  })

  it('needs the address; the pin is optional, but both coordinates or neither', () => {
    expect(pickIssueCode(codes(customerLocationSchema.safeParse({ ...home, address: ' ' })), FORM_ERROR_PRIORITY.location)).toBe('location.address')
    expect(customerLocationSchema.parse({ address: home.address })).toEqual({ address: home.address })
    expect(codes(customerLocationSchema.safeParse({ address: home.address, lat: pin.lat }))).toContain('field.invalid')
    expect(codes(customerLocationSchema.safeParse({ ...home, lat: 123 }))).toContain('field.invalid')
  })

  it('joins the details and the address into one line', () => {
    expect(joinAddress({ address: 'Mirpur 10', details: 'House 1' })).toBe('House 1, Mirpur 10')
    expect(joinAddress({ address: 'Mirpur 10', details: '  ' })).toBe('Mirpur 10')
  })

  it('rejects coordinates off the globe', () => {
    expect(geoPointSchema.safeParse({ lat: 91, lng: 0 }).success).toBe(false)
    expect(geoPointSchema.safeParse({ lat: 0, lng: -181 }).success).toBe(false)
    expect(geoPointSchema.safeParse({ lat: '23.8', lng: 90.4 }).success).toBe(false)
  })

  it('reads the reverse-geocoding query from strings, Bangla by default', () => {
    expect(reverseGeocodeQuerySchema.parse({ lat: '23.8', lng: '90.4' })).toEqual({ lat: 23.8, lng: 90.4, lang: 'bn' })
  })

  it('builds a pin only from two set columns', () => {
    expect(toGeoPoint(23.8, 90.4)).toEqual({ lat: 23.8, lng: 90.4 })
    expect(toGeoPoint(23.8, null)).toBeNull()
  })
})
