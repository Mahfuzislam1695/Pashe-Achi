import { describe, expect, it } from 'vitest'

import { defaultDeliveryOption, pickDeliveryOption } from './delivery-options'

const normal = { id: 'normal', asap: false }
const express = { id: 'express', asap: false }
const emergency = { id: 'emergency', asap: true }

describe('delivery types', () => {
  it('start on the first type that is not এখনই', () => {
    expect(defaultDeliveryOption([emergency, normal, express])).toBe(normal)
    expect(defaultDeliveryOption([express, normal])).toBe(express)
  })

  it('start on an এখনই type only when every type is one, and on nothing without types', () => {
    expect(defaultDeliveryOption([emergency])).toBe(emergency)
    expect(defaultDeliveryOption([])).toBeUndefined()
  })

  it('keep the chosen type while it is offered, else fall back to the default', () => {
    expect(pickDeliveryOption([normal, emergency], 'emergency')).toBe(emergency)
    expect(pickDeliveryOption([normal, emergency], 'gone')).toBe(normal)
    expect(pickDeliveryOption([normal, emergency], null)).toBe(normal)
  })
})
