import { describe, expect, it } from 'vitest'

import { calcBazar, calcMedicine, calcParcel, calcShifting, DEFAULT_PRICING, storedPricing } from './pricing'

// Totals from the paper sketches.
describe('pricing', () => {
  it('bazar: items + shopping fee + delivery (sketch total 760)', () => {
    expect(calcBazar(DEFAULT_PRICING, [300, 150, undefined, '80'])).toEqual({ itemsTotal: 530, serviceFee: 150, deliveryFee: 80, total: 760 })
  })

  it('bazar: blank, negative and invalid prices count as 0', () => {
    expect(calcBazar(DEFAULT_PRICING, ['', '-20', 'abc', null]).itemsTotal).toBe(0)
  })

  it('medicine: items + delivery (sketch total 160)', () => {
    expect(calcMedicine(DEFAULT_PRICING, [100])).toEqual({ itemsTotal: 100, serviceFee: 0, deliveryFee: 60, total: 160 })
  })

  it('shifting: vehicle + labour + floors (sketch total 1420)', () => {
    expect(calcShifting(DEFAULT_PRICING, { vehicleRate: 1200, labourers: 1, loadingFloor: 1, unloadingFloor: 1 })).toEqual({
      itemsTotal: 1200,
      serviceFee: 220,
      deliveryFee: 0,
      total: 1420,
    })
  })

  it('shifting: labour and floors only until staff price the vehicle', () => {
    expect(calcShifting(DEFAULT_PRICING, { vehicleRate: null, labourers: 1, loadingFloor: 1, unloadingFloor: 1 })).toEqual({
      itemsTotal: 0,
      serviceFee: 220,
      deliveryFee: 0,
      total: 220,
    })
  })

  it('shifting: scales with labourers and floors', () => {
    expect(calcShifting(DEFAULT_PRICING, { vehicleRate: 1200, labourers: 3, loadingFloor: 5, unloadingFloor: 2 }).total).toBe(1200 + 450 + 250 + 40)
  })

  it('parcel: delivery only', () => {
    expect(calcParcel(DEFAULT_PRICING).total).toBe(60)
  })

  it('bazar and medicine: the chosen delivery type sets the delivery charge', () => {
    expect(calcBazar(DEFAULT_PRICING, [], 200)).toEqual({ itemsTotal: 0, serviceFee: 150, deliveryFee: 200, total: 350 })
    expect(calcMedicine(DEFAULT_PRICING, [100], 120)).toEqual({ itemsTotal: 100, serviceFee: 0, deliveryFee: 120, total: 220 })
    // Without one, the default type's charge that Catalog sends.
    expect(calcBazar(DEFAULT_PRICING, []).deliveryFee).toBe(DEFAULT_PRICING.bazarDeliveryFee)
  })

  it('stores only the fees Catalog keeps: the bazar, medicine and LPG delivery charges are the delivery types\'', () => {
    const stored = storedPricing(DEFAULT_PRICING)
    expect(stored).not.toHaveProperty('bazarDeliveryFee')
    expect(stored).not.toHaveProperty('medicineDeliveryFee')
    expect(stored).not.toHaveProperty('lpgDeliveryFee')
    expect(stored.parcelDeliveryFee).toBe(DEFAULT_PRICING.parcelDeliveryFee)
  })
})
