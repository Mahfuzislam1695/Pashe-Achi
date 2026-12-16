import type { Text } from './enums'

/**
 * Delivery types (ডেলিভারির ধরন) are what the bazar and medicine forms let the customer choose:
 * staff make them in Catalog, each service its own list (নরমাল, ইমার্জেন্সি, …), with a charge
 * and, for some, "এখনই": delivered as soon as possible, so the form asks for no date or time.
 */
export interface DeliveryChoice {
  asap: boolean
}

/**
 * The type a form starts with, and the one an order sent without a type gets (app 1.0.0): the
 * first in list order that isn't এখনই, else the first. Undefined only when the list is empty.
 */
export function defaultDeliveryOption<T extends DeliveryChoice>(options: readonly T[]): T | undefined {
  return options.find(option => !option.asap) ?? options[0]
}

/** The chosen type when it is still offered, otherwise the default. */
export function pickDeliveryOption<T extends DeliveryChoice & { id: string }>(options: readonly T[], id: string | null | undefined): T | undefined {
  return options.find(option => option.id === id) ?? defaultDeliveryOption(options)
}

/** What an order says about its delivery type: its name then, and whether it was এখনই. */
export interface OrderDeliveryDto {
  name: Text
  asap: boolean
}

/** "যত দ্রুত সম্ভব": what an এখনই order shows in place of the time it was given. */
export const ASAP_LABEL: Text = { bn: 'যত দ্রুত সম্ভব', en: 'As soon as possible' }
