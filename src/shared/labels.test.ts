import { describe, expect, it } from 'vitest'

import { orderServiceLabel, withBazarType } from './labels'

describe('bazar names with their kind', () => {
  it('name an order: a bazar one says পাইকারি or খুচরা, the other services only themselves', () => {
    expect(orderServiceLabel({ service: 'bazar', wholesale: true })).toEqual({ bn: 'কাঁচা বাজার - পাইকারি', en: 'Fresh market - Wholesale' })
    expect(orderServiceLabel({ service: 'bazar' })).toEqual({ bn: 'কাঁচা বাজার - খুচরা', en: 'Fresh market - Retail' })
    expect(orderServiceLabel({ service: 'lpg', wholesale: false })).toEqual({ bn: 'LPG', en: 'LPG' })
  })

  it("name Home's two sections after the heading staff set", () => {
    expect(withBazarType({ bn: 'তাজা বাজার', en: 'Fresh food' }, true)).toEqual({ bn: 'তাজা বাজার - পাইকারি', en: 'Fresh food - Wholesale' })
    expect(withBazarType({ bn: 'তাজা বাজার', en: 'Fresh food' }, false)).toEqual({ bn: 'তাজা বাজার - খুচরা', en: 'Fresh food - Retail' })
  })
})
