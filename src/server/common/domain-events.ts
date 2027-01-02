import type { ActorType, FreeDeliverySource, OrderStatus, QualifyEvent, ReferralProgress } from '@/shared'

import type { OrderWithRelations } from '../orders/order.mapper'

/**
 * In-process domain events (via @nestjs/event-emitter). Services emit them after the database
 * write commits; the notifications module listens and delivers in-app/realtime messages.
 */
export const DOMAIN_EVENTS = {
  orderCreated: 'order.created',
  orderStatusChanged: 'order.status_changed',
  orderQuoted: 'order.quoted',
  customerBlocked: 'customer.blocked',
  customerDeleted: 'customer.deleted',
  referralJoined: 'referral.joined',
  referralQualified: 'referral.qualified',
  freeDeliveryGranted: 'free_delivery.granted',
} as const

export interface OrderCreatedEvent {
  order: OrderWithRelations
}

export interface OrderStatusChangedEvent {
  order: OrderWithRelations
  from: OrderStatus
  to: OrderStatus
  note: string | null
  by: ActorType
}

/** The bill before a quote: the fees the customer saw when ordering, or the last quote's. */
export interface QuotedBill {
  itemsTotal: number
  serviceFee: number
  deliveryFee: number
  total: number
}

/** Staff sent a bazar, medicine or shifting order's price (from PENDING) or a new one (from QUOTED). */
export interface OrderQuotedEvent {
  order: OrderWithRelations
  from: OrderStatus
  previous: QuotedBill
  note: string | null
}

/** A friend signed up with the customer's code; they count once `qualifyOn` happens. */
export interface ReferralJoinedEvent {
  referrerId: string
  friendName: string
  qualifyOn: QualifyEvent
}

/** A friend now counts; `deliveries` is what it earned (0 until the last friend of a set). */
export interface ReferralQualifiedEvent {
  referrerId: string
  friendName: string
  deliveries: number
  progress: ReferralProgress
}

/** Free deliveries given outside an order: by staff, for joining with a code, or after staff eased the rules. */
export interface FreeDeliveryGrantedEvent {
  userId: string
  count: number
  source: FreeDeliverySource
}

/** customerBlocked and customerDeleted: the customer's open sockets are closed. */
export interface CustomerBlockedEvent {
  userId: string
}
