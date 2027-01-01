import { describe, expect, it } from 'vitest'

import { createBazarOrderSchema, FORM_ERROR_PRIORITY } from './schemas/orders'
import { productSchema, updateProductSchema } from './schemas/products'
import { validateForm } from './validate'

const order = { address: 'দোকান ৩, কাঁঠালবাগান', contactMobile: '01712345678', items: [{ name: 'চাল', quantity: '50 কেজি' }] }
const check = (body: object) => {
  const result = validateForm(createBazarOrderSchema, body, FORM_ERROR_PRIORITY.bazar)
  return result.success ? 'ok' : result.code
}

describe('the name of the shop, organisation or house', () => {
  it('is required in the box of a পাইকারি list', () => {
    expect(check({ ...order, wholesale: true, placeName: '' })).toBe('bazar.place_name')
    expect(check({ ...order, wholesale: true, placeName: '   ' })).toBe('bazar.place_name')
    expect(check({ ...order, wholesale: true, placeName: 'মায়ের দোয়া স্টোর' })).toBe('ok')
    expect(createBazarOrderSchema.parse({ ...order, wholesale: true, placeName: ' মায়ের দোয়া স্টোর ' }).placeName).toBe('মায়ের দোয়া স্টোর')
  })

  it('may be missing altogether: a খুচরা list, and an app from before the box', () => {
    expect(check(order)).toBe('ok')
    expect(check({ ...order, wholesale: true })).toBe('ok')
  })

  it('is asked for after the address and the lines, and before the 10 kg', () => {
    expect(check({ ...order, wholesale: true, placeName: '', address: '' })).toBe('bazar.details')
    expect(check({ ...order, wholesale: true, placeName: '', items: [{ name: 'চাল', quantity: '' }] })).toBe('bazar.rows')
    expect(check({ ...order, wholesale: true, placeName: '', items: [{ name: 'চাল', quantity: '2 কেজি' }] })).toBe('bazar.place_name')
  })
})

describe('a product sold পাইকারি', () => {
  it('is only changed by what is sent', () => {
    expect(productSchema.parse({ service: 'bazar', nameBn: 'চাল', wholesale: true }).wholesale).toBe(true)
    expect(productSchema.parse({ service: 'bazar', nameBn: 'চাল' })).not.toHaveProperty('wholesale')
    expect(updateProductSchema.parse({ nameBn: 'চাল' })).not.toHaveProperty('wholesale')
  })
})
