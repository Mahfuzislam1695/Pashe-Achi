import { describe, expect, it } from 'vitest'

import { bazarLinePrice, listKg, parseQuantity, pickVariant, type PricedProduct, quantityChoices, quantityFactor, rateLabel, wholesalePriced } from './bazar-price'
import cases from './bazar-price.cases.json'

// The cases are shared with the app (mobile/test/bazar_price_test.dart), so both price a line alike.
type PriceCase = { product: PricedProduct; line: { quantity: string; variety: string | null }; price: number | null }
type WholesaleCase = PriceCase & { wholesalePrice: number | null }

describe('bazar line prices', () => {
  it.each(cases.factors as [string, string, number | null][])('%s of %s is %s', (line, product, factor) => {
    expect(quantityFactor(line, product)).toBe(factor)
  })

  it.each((cases.prices as PriceCase[]).map(entry => [entry.line.quantity, entry.line.variety, entry] as const))('%s %s', (_quantity, _variety, entry) => {
    expect(bazarLinePrice(entry.product, entry.line)).toBe(entry.price)
  })

  it.each(cases.choices as [string, string[]][])('quick picks for %s', (product, choices) => {
    expect(quantityChoices(product)).toEqual(choices)
  })

  it.each(cases.wholesaleChoices as [string, string[]][])('wholesale quick picks for %s', (product, choices) => {
    expect(quantityChoices(product, true)).toEqual(choices)
  })

  it.each(cases.weights as [string[], number][])('%j weighs %s kg', (quantities, kg) => {
    expect(listKg(quantities.map(quantity => ({ quantity })))).toBe(kg)
  })

  it.each((cases.wholesalePrices as WholesaleCase[]).map(entry => [entry.line.quantity, entry.price, entry.wholesalePrice, entry] as const))('%s is %s retail and %s wholesale', (_quantity, _retail, _wholesale, entry) => {
    expect(bazarLinePrice(entry.product, entry.line)).toBe(entry.price)
    expect(bazarLinePrice(wholesalePriced(entry.product), entry.line)).toBe(entry.wholesalePrice)
  })

  it('never puts a retail price on a wholesale list, and changes nothing else', () => {
    const product: PricedProduct = { quantity: '1 কেজি', variants: [{ variety: 'পুকুরের', price: 345 }, { variety: null, price: 300, wholesalePrice: 250 }] }
    expect(wholesalePriced(product)).toEqual({ quantity: '1 কেজি', variants: [{ variety: 'পুকুরের', price: null }, { variety: null, price: 250, wholesalePrice: 250 }] })
    expect(product.variants.map(variant => variant.price)).toEqual([345, 300])
  })

  it.each(cases.rates as [number, string | null, string][])('৳%s for %s', (price, product, label) => {
    expect(rateLabel(price, product)).toBe(label)
  })

  it('reads amounts and units', () => {
    expect(parseQuantity('২ কেজি')).toMatchObject({ amount: 2, unit: { kind: 'mass', base: 1000 } })
    expect(parseQuantity('3')).toEqual({ amount: 3, unit: null })
    expect(parseQuantity('2 আঁটি')).toMatchObject({ amount: 2, unit: { kind: 'other', key: 'আঁটি' } })
    expect(parseQuantity('বড় দেখে')).toBeNull()
    expect(parseQuantity('')).toBeNull()
  })

  it('picks the variety a line names', () => {
    const variants = [{ variety: 'পুকুরের', price: 345 }, { variety: 'নদীর', price: 480 }]
    expect(pickVariant(variants, 'নদীর')?.price).toBe(480)
    expect(pickVariant(variants, ' NODIR ')).toBeNull()
    expect(pickVariant(variants, '')?.price).toBe(345)
    expect(pickVariant([], 'নদীর')).toBeNull()
  })
})
