import { describe, expect, it } from 'vitest'

import { isoDateInBd } from './format'
import { lpgSize } from './lpg'
import { calcLpg, DEFAULT_PRICING } from './pricing'
import { createLpgOrderSchema, FORM_ERROR_PRIORITY, MAX_LPG_COUNT } from './schemas/orders'
import { productSchema, updateProductSchema } from './schemas/products'
import { validateForm } from './validate'

const check = (body: object) => validateForm(createLpgOrderSchema, body, FORM_ERROR_PRIORITY.lpg)
const order = {
  address: 'বাসা ১, রোড ২, মিরপুর',
  contactMobile: '01711111111',
  schedule: { date: isoDateInBd(), time: '10:00' },
  items: [{ productId: 'lpg_igas', variety: '12 kg', count: 2 }],
  total: 2980,
}

describe('LPG', () => {
  it('bills each line at its unit price times the count, plus delivery (the sketch: 2 × 12 kg, 1 × 15 kg)', () => {
    const lines = [
      { unitPrice: 1450, count: 2 },
      { unitPrice: 1780, count: 1 },
    ]
    expect(calcLpg(DEFAULT_PRICING, lines)).toEqual({ itemsTotal: 4680, serviceFee: 0, deliveryFee: 80, total: 4760 })
    // The chosen delivery type sets the charge.
    expect(calcLpg(DEFAULT_PRICING, lines, 200).total).toBe(4880)
    expect(calcLpg(DEFAULT_PRICING, []).total).toBe(80)
  })

  it('finds a size by its exact name, only while it has a price', () => {
    const sizes = [
      { variety: '12 kg', price: 1450 },
      { variety: '35 kg', price: null },
    ]
    expect(lpgSize(sizes, ' 12 KG ')?.price).toBe(1450)
    expect(lpgSize(sizes, '35 kg')).toBeNull()
    expect(lpgSize(sizes, '45 kg')).toBeNull()
    // Never guesses a size the customer did not name.
    expect(lpgSize(sizes, undefined)).toBeNull()
    expect(lpgSize([{ variety: null, price: 350 }], undefined)?.price).toBe(350)
  })

  it('needs an address, a mobile and at least one item, each 1 to 20', () => {
    expect(check(order).success).toBe(true)
    expect(check({ ...order, items: [] })).toMatchObject({ success: false, code: 'lpg.details' })
    expect(check({ ...order, address: ' ' })).toMatchObject({ success: false, code: 'lpg.details' })
    for (const count of [0, -1, 1.5, MAX_LPG_COUNT + 1]) {
      expect(check({ ...order, items: [{ productId: 'lpg_igas', count }] })).toMatchObject({ success: false, code: 'lpg.items' })
    }
    expect(check({ ...order, contactMobile: '123' })).toMatchObject({ success: false, code: 'mobile.invalid' })
    expect(check({ ...order, total: undefined }).success).toBe(false)
  })

  it('keeps the kind on a product, and never resets it in an edit that leaves it out', () => {
    expect(productSchema.parse({ service: 'lpg', nameBn: 'আই গ্যাস', lpgKind: 'GAS', variants: [{ variety: '12 kg', price: 1450 }] })).toMatchObject({ lpgKind: 'GAS' })
    expect(productSchema.safeParse({ service: 'lpg', nameBn: 'আই গ্যাস', lpgKind: 'WATER' }).success).toBe(false)
    expect(updateProductSchema.parse({ nameBn: 'আই গ্যাস' })).not.toHaveProperty('lpgKind')
  })
})
