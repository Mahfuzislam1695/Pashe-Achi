export const LANGS = ['bn', 'en'] as const
export type Lang = (typeof LANGS)[number]

/** A string in both app languages. */
export type Text = { bn: string; en: string }

export const SERVICE_IDS = ['bazar', 'shifting', 'medicine', 'parcel', 'lpg'] as const
export type ServiceId = (typeof SERVICE_IDS)[number]

/**
 * The services ordered as a list of lines (কাঁচা বাজার, জরুরী ঔষুধ, LPG). Their forms offer the
 * delivery types staff make in Catalog (নরমাল, ইমার্জেন্সি, …) and the products staff set up: bazar and
 * medicine suggest them as the customer types; LPG sells exactly those, at their exact prices.
 */
export const LIST_SERVICES = ['bazar', 'medicine', 'lpg'] as const satisfies readonly ServiceId[]
export type ListService = (typeof LIST_SERVICES)[number]
export const isListService = (service: ServiceId): service is ListService => (LIST_SERVICES as readonly ServiceId[]).includes(service)

/** An LPG product: a gas refill (picked by brand and cylinder size) or an accessory (রেগুলেটর, পাইপ). A new cylinder is a gas's size at its other price, not a product. */
export const LPG_KINDS = ['GAS', 'ACCESSORY'] as const
export type LpgKind = (typeof LPG_KINDS)[number]

export const ORDER_STATUSES = ['PENDING', 'QUOTED', 'BOOKED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/**
 * Services whose prices staff set on each order: the customer sends the order (no prices), staff
 * send a quote (QUOTED), and the order is booked only when the customer confirms it. Bazar and
 * medicine lines are priced one by one; shifting's vehicle rent is priced by distance (its labour
 * and floors come from the Catalog). Parcel is priced from the Catalog and LPG from its products'
 * prices, so their bills are exact at once.
 */
export const QUOTED_SERVICES: readonly ServiceId[] = ['bazar', 'medicine', 'shifting']
export const isQuotedService = (service: ServiceId) => QUOTED_SERVICES.includes(service)

/** A bazar, medicine or shifting order still waiting for staff to price it. */
export const isAwaitingPrice = (service: ServiceId, status: OrderStatus) => isQuotedService(service) && status === 'PENDING'

/** Which status an admin may move an order to from its current status (see adminNextStatuses). */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['BOOKED', 'CANCELLED'],
  // Waiting for the customer: they confirm (→ BOOKED) or cancel; staff can only cancel.
  QUOTED: ['CANCELLED'],
  BOOKED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
}

/** The statuses staff may pick next. A bazar, medicine or shifting order leaves PENDING through a quote, not a status change. */
export const adminNextStatuses = (service: ServiceId, status: OrderStatus): readonly OrderStatus[] =>
  isQuotedService(service) && status === 'PENDING' ? ['CANCELLED'] : ORDER_TRANSITIONS[status]

/** Customers may cancel their own order until it is booked (also while deciding on a quote). */
export const CUSTOMER_CANCELLABLE: readonly OrderStatus[] = ['PENDING', 'QUOTED']

/** Staff can price (and re-price) a quoted order until the customer confirms; then the bill is locked. */
export const QUOTE_EDITABLE: readonly OrderStatus[] = ['PENDING', 'QUOTED']

/** Orders still in motion. A customer can delete their account only when none are left. */
export const ACTIVE_ORDER_STATUSES = ['PENDING', 'QUOTED', 'BOOKED', 'IN_PROGRESS'] as const satisfies readonly OrderStatus[]

/**
 * The orders whose bill counts as revenue: the bills customers have accepted (booked, on the way or
 * delivered). A PENDING bazar or medicine order holds only its fees until staff price it, and a
 * QUOTED one is still an offer, so neither counts.
 */
export const REVENUE_STATUSES = ['BOOKED', 'IN_PROGRESS', 'COMPLETED'] as const satisfies readonly OrderStatus[]
export const isRevenue = (status: OrderStatus) => (REVENUE_STATUSES as readonly OrderStatus[]).includes(status)

/** How the admin order list can be sorted. */
export const ORDER_SORTS = ['newest', 'oldest', 'total_desc', 'total_asc', 'scheduled_asc'] as const
export type OrderSort = (typeof ORDER_SORTS)[number]

/** What a home page banner's button can open. */
export const HOME_BANNER_TARGETS = [...SERVICE_IDS, 'offers'] as const
export type HomeBannerTarget = (typeof HOME_BANNER_TARGETS)[number]

/** The colours a home page category tile can have. */
export const HOME_TONES = ['blue', 'coral', 'green', 'orange', 'violet', 'neutral'] as const
export type HomeTone = (typeof HOME_TONES)[number]

/** The home page sections with an editable heading and a show/hide switch. */
export const HOME_SECTIONS = ['categories', 'services', 'offers'] as const
export type HomeSectionId = (typeof HOME_SECTIONS)[number]

/** How the admin customer list can be sorted. */
export const CUSTOMER_SORTS = ['newest', 'oldest', 'name', 'orders_desc', 'points_desc'] as const
export type CustomerSort = (typeof CUSTOMER_SORTS)[number]

/** running: customers see it now; upcoming: starts later; ended: past its last day; off: switched off by staff. */
export const OFFER_STATUSES = ['running', 'upcoming', 'ended', 'off'] as const
export type OfferStatus = (typeof OFFER_STATUSES)[number]

export const NOTIFICATION_TYPES = ['ORDER_CREATED', 'ORDER_STATUS', 'ORDER_BILL', 'ANNOUNCEMENT', 'OFFER', 'REFERRAL'] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

/** The phones the Kingfisher app (Flutter) runs on; each registers for push through Firebase Cloud Messaging. */
export const DEVICE_PLATFORMS = ['android', 'ios'] as const
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number]

/** Who acted, in the order timeline and the history log. */
export const ACTOR_TYPES = ['CUSTOMER', 'ADMIN', 'SYSTEM'] as const
export type ActorType = (typeof ACTOR_TYPES)[number]

/** The kinds of record the history log (AuditLog) is about. */
export const AUDIT_ENTITIES = ['ORDER', 'CUSTOMER', 'STAFF', 'PRICING', 'VEHICLE', 'SUPPORT', 'ANNOUNCEMENT', 'DELIVERY_HOURS', 'OFFER', 'CUSTOMER_AUTH', 'ROLE', 'SYSTEM', 'HOME', 'DELIVERY_OPTION', 'PRODUCT', 'REFERRAL'] as const
export type AuditEntity = (typeof AUDIT_ENTITIES)[number]

/** Every action the history log records (same order as the AuditAction enum in schema.prisma). */
export const AUDIT_ACTIONS = [
  'CUSTOMER_SIGNED_UP',
  'CUSTOMER_PROFILE_UPDATED',
  'CUSTOMER_PASSWORD_CHANGED',
  'CUSTOMER_BLOCKED',
  'CUSTOMER_UNBLOCKED',
  'CUSTOMER_POINTS_CHANGED',
  'ORDER_CREATED',
  'ORDER_STATUS_CHANGED',
  'ORDER_BILL_UPDATED',
  'PRICING_UPDATED',
  'VEHICLE_CREATED',
  'VEHICLE_UPDATED',
  'SUPPORT_UPDATED',
  'STAFF_CREATED',
  'STAFF_UPDATED',
  'STAFF_PASSWORD_RESET',
  'ADMIN_SIGNED_IN',
  'ADMIN_SIGN_IN_FAILED',
  'ADMIN_SIGNED_OUT',
  'ADMIN_PASSWORD_CHANGED',
  'ANNOUNCEMENT_SENT',
  'DELIVERY_HOURS_UPDATED',
  'CUSTOMER_LOCATION_ADDED',
  'CUSTOMER_LOCATION_UPDATED',
  'CUSTOMER_LOCATION_DELETED',
  'OFFER_CREATED',
  'OFFER_UPDATED',
  'OFFER_DELETED',
  'OFFER_ANNOUNCED',
  'CUSTOMER_AUTH_UPDATED',
  'ROLE_CREATED',
  'ROLE_UPDATED',
  'ROLE_DELETED',
  'CUSTOMER_DELETED',
  'SYSTEM_BACKUP_DOWNLOADED',
  'APK_UPLOADED',
  'APK_REMOVED',
  'HOME_CREATED',
  'HOME_UPDATED',
  'HOME_DELETED',
  'DELIVERY_OPTION_CREATED',
  'DELIVERY_OPTION_UPDATED',
  'DELIVERY_OPTION_DELETED',
  'PRODUCT_CREATED',
  'PRODUCT_UPDATED',
  'PRODUCT_DELETED',
  'REFERRAL_SETTINGS_UPDATED',
  'REFERRAL_JOINED',
  'REFERRAL_QUALIFIED',
  'REFERRAL_REWARDED',
  'FREE_DELIVERY_GRANTED',
  'FREE_DELIVERY_REVOKED',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

/** The actions grouped by the record they are about (the history page's filters). */
export const AUDIT_ACTIONS_BY_ENTITY: Record<AuditEntity, readonly AuditAction[]> = {
  ORDER: ['ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_BILL_UPDATED'],
  CUSTOMER: [
    'CUSTOMER_SIGNED_UP',
    'CUSTOMER_PROFILE_UPDATED',
    'CUSTOMER_PASSWORD_CHANGED',
    'CUSTOMER_LOCATION_ADDED',
    'CUSTOMER_LOCATION_UPDATED',
    'CUSTOMER_LOCATION_DELETED',
    'CUSTOMER_BLOCKED',
    'CUSTOMER_UNBLOCKED',
    'CUSTOMER_POINTS_CHANGED',
    'CUSTOMER_DELETED',
  ],
  STAFF: ['STAFF_CREATED', 'STAFF_UPDATED', 'STAFF_PASSWORD_RESET', 'ADMIN_SIGNED_IN', 'ADMIN_SIGN_IN_FAILED', 'ADMIN_SIGNED_OUT', 'ADMIN_PASSWORD_CHANGED'],
  PRICING: ['PRICING_UPDATED'],
  VEHICLE: ['VEHICLE_CREATED', 'VEHICLE_UPDATED'],
  SUPPORT: ['SUPPORT_UPDATED'],
  ANNOUNCEMENT: ['ANNOUNCEMENT_SENT'],
  DELIVERY_HOURS: ['DELIVERY_HOURS_UPDATED'],
  OFFER: ['OFFER_CREATED', 'OFFER_UPDATED', 'OFFER_DELETED', 'OFFER_ANNOUNCED'],
  CUSTOMER_AUTH: ['CUSTOMER_AUTH_UPDATED'],
  ROLE: ['ROLE_CREATED', 'ROLE_UPDATED', 'ROLE_DELETED'],
  SYSTEM: ['SYSTEM_BACKUP_DOWNLOADED', 'APK_UPLOADED', 'APK_REMOVED'],
  HOME: ['HOME_CREATED', 'HOME_UPDATED', 'HOME_DELETED'],
  DELIVERY_OPTION: ['DELIVERY_OPTION_CREATED', 'DELIVERY_OPTION_UPDATED', 'DELIVERY_OPTION_DELETED'],
  PRODUCT: ['PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_DELETED'],
  REFERRAL: ['REFERRAL_SETTINGS_UPDATED', 'REFERRAL_JOINED', 'REFERRAL_QUALIFIED', 'REFERRAL_REWARDED', 'FREE_DELIVERY_GRANTED', 'FREE_DELIVERY_REVOKED'],
}

/** Where the REST API lives on the one server: /api/v1. The pages call it on their own origin. */
export const API_PREFIX = 'api/v1'

/** Socket.IO namespace and event names used by the API gateway and both front ends. */
export const SOCKET_NAMESPACE = '/ws'
export const SOCKET_EVENTS = {
  /** A notification row was created for the connected user or admin. Payload: NotificationDto. */
  notificationNew: 'notification:new',
  /** Admins only: a customer placed an order. Payload: OrderSummary. */
  orderNew: 'order:new',
  /** An order changed (status or bill). Payload: OrderSummary. */
  orderUpdated: 'order:updated',
} as const
