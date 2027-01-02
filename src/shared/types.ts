import type { ActorType, AuditAction, AuditEntity, HomeBannerTarget, HomeSectionId, HomeTone, Lang, ListService, LpgKind, NotificationType, OfferStatus, OrderStatus, ServiceId, Text } from './enums'
import type { DeliveryHours } from './delivery-hours'
import type { OrderDeliveryDto } from './delivery-options'
import type { GeoPoint } from './geo'
import type { Permission } from './permissions'
import type { Pricing } from './pricing'
import type { FreeDeliverySource, FreeDeliveryState, ReferralProgram, ReferralProgress, ReferralStatus } from './referral'
import type { BackupFormat } from './schemas/system'

// Response bodies of the API. Dates are ISO 8601 strings; amounts are whole taka.

export interface Paginated<T> {
  items: T[]
  /** Pass as `cursor` to get the next page; null on the last page. */
  nextCursor: string | null
}

/** A numbered page of an admin list: `total` rows match the filters, split into `pageCount` pages of `limit`. */
export interface PagedList<T> {
  items: T[]
  total: number
  page: number
  limit: number
  pageCount: number
}

export interface CustomerDto {
  id: string
  name: string
  mobile: string
  /** আমার লোকেশন. Null until the customer gives an address. */
  location: CustomerLocationDto | null
  points: number
  lang: Lang
  createdAt: string
}

/**
 * The customer's one location: the typed address, the house/flat/road, and the pin that app versions
 * before 1.0.8 may set and read (null for both without one; nothing else shows it).
 */
export interface CustomerLocationDto {
  address: string
  details: string
  lat: number | null
  lng: number | null
}

/** GET /geo/reverse (app versions before 1.0.8): the address for a pin, or null when the lookup found nothing or failed. */
export interface ReverseGeocodeDto {
  address: string | null
}

export interface AdminCustomerDto extends CustomerDto {
  isBlocked: boolean
  /** The customer deleted their account: the row stays (their past orders point to it) without personal details. */
  deleted: boolean
  orderCount: number
  lastOrderAt: string | null
}

/** A staff member's role as other records show it. */
export interface RoleRef {
  id: string
  name: Text
  /** The Super admin role: every permission, never edited. */
  isSystem: boolean
}

export interface AdminDto {
  id: string
  name: string
  mobile: string
  role: RoleRef
  /** What this admin may do: the role's permissions (every permission for the system role). */
  permissions: Permission[]
  isActive: boolean
  createdAt: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  /** When the access token expires; refresh before this. */
  accessTokenExpiresAt: string
}

/** Login/signup/refresh response. Browsers also get the tokens as httpOnly cookies. */
export interface AuthResponse<TUser> {
  user: TUser
  tokens: AuthTokens
}

export interface VehicleDto {
  id: string
  slug: string
  name: Text
  rate: number
  isActive: boolean
  sortOrder: number
}

/**
 * A delivery type the bazar, medicine or LPG form offers (নরমাল, ইমার্জেন্সি, …), made by staff in
 * Catalog. `asap` (এখনই): no date or time to choose; the order is for today, now.
 */
export interface DeliveryOptionDto {
  id: string
  service: ListService
  name: Text
  /** The delivery charge an order of this type starts with (staff may change it in the quote). */
  fee: number
  asap: boolean
  isActive: boolean
  sortOrder: number
}

export interface SupportSettings {
  phone: string
  whatsapp: string
}

/** Whether customers sign up and log in with a password. Off: the mobile number alone (the super admin's switch). */
export interface CustomerAuthSettings {
  password: boolean
}

/** Everything a customer screen needs to price an order: GET /catalog. */
export interface CatalogDto {
  pricing: Pricing
  vehicles: VehicleDto[]
  support: SupportSettings
  /** The ডেলিভারি টাইম windows per service; an empty list means any time. */
  deliveryHours: DeliveryHours
  /** Whether the customer sign-in screens show the password box. */
  customerAuth: CustomerAuthSettings
  /**
   * The delivery types of the bazar, medicine and LPG forms, in list order (customers get the active
   * ones; the admin panel all of them). `pricing.bazarDeliveryFee`, `medicineDeliveryFee` and
   * `lpgDeliveryFee` are each list's default type's charge (`defaultDeliveryOption`).
   */
  deliveryOptions: Record<ListService, DeliveryOptionDto[]>
  /** Refer & share: how many friends earn how many free deliveries, and where those may be used. */
  referral: ReferralProgram
}

export interface OrderCustomerRef {
  id: string
  name: string
  mobile: string
}

export interface OrderSummary {
  id: string
  number: number
  /** PA-<number> */
  code: string
  service: ServiceId
  status: OrderStatus
  /** One line for lists and notifications, e.g. "Rice, potatoes" or "Mirpur 10 → Uttara". */
  summary: string
  total: number
  scheduledDate: string
  /** HH:mm. For an এখনই order, the time it was placed (show ASAP_LABEL in its place). */
  scheduledTime: string
  /** The delivery type a bazar, medicine or LPG order was placed with; null for shifting, parcel and orders from before delivery types. */
  delivery: OrderDeliveryDto | null
  /** Bazar: a পাইকারি (wholesale) order; false is খুচরা, and every other service (orderServiceLabel names it). */
  wholesale: boolean
  createdAt: string
  /** Present in admin responses. */
  customer?: OrderCustomerRef
}

export interface OrderItemDto {
  id: string
  position: number
  name: string
  quantity: string
  variety: string | null
  company: string | null
  category: string | null
  price: number | null
  /** LPG: how many, and the price of one (`price` is their product); null on the other services' lines. */
  count: number | null
  unitPrice: number | null
}

export interface ShiftingDetailDto {
  loadingArea: string
  unloadingArea: string
  loadingPin: GeoPoint | null
  unloadingPin: GeoPoint | null
  vehicleId: string | null
  vehicleName: Text
  /** The vehicle rent staff set by distance; null until they send the price. */
  vehicleRate: number | null
  labourers: number
  wagePerLabourer: number
  loadingFloor: number
  loadingRatePerFloor: number
  unloadingFloor: number
  unloadingRatePerFloor: number
}

export interface ParcelDetailDto {
  product: string
  weight: string | null
  pickupAddress: string
  dropoffAddress: string
  pickupPin: GeoPoint | null
  dropoffPin: GeoPoint | null
  receiverMobile: string
}

export interface UploadDto {
  id: string
  originalName: string
  mime: string
  size: number
  createdAt: string
}

export type OrderEventActor = ActorType

export interface OrderEventDto {
  id: string
  from: OrderStatus | null
  to: OrderStatus
  note: string | null
  actor: OrderEventActor
  adminName: string | null
  createdAt: string
}

export interface OrderDetail extends OrderSummary {
  contactMobile: string
  /** পাইকারি: the shop, organisation or house the goods go to; null on every other order, and on পাইকারি ones from apps without the box. */
  placeName: string | null
  address: string | null
  /** The map pin for `address`, if an app version before 1.0.8 sent one. No screen shows it. */
  addressPin: GeoPoint | null
  note: string | null
  itemsTotal: number
  serviceFee: number
  /** What the order pays for delivery: after a free delivery, so the bill's parts always add up to `total`. */
  deliveryFee: number
  /** What a free delivery took off; the charge without it is `deliveryFee + deliveryDiscount`. */
  deliveryDiscount: number
  /** The order holds one of the customer's free deliveries (given back when it is cancelled). */
  freeDelivery: boolean
  items: OrderItemDto[]
  shifting: ShiftingDetailDto | null
  parcel: ParcelDetailDto | null
  prescription: UploadDto | null
  events: OrderEventDto[]
  canCancel: boolean
  /** Staff sent the prices (QUOTED): the customer can confirm them (or cancel). */
  canConfirm: boolean
  /** How many quotes staff have sent (0 before the first). A confirm names the one the customer saw. */
  quoteVersion: number
}

export interface NotificationData {
  orderId?: string
  orderCode?: string
  status?: OrderStatus
  /** OFFER notifications: open আজকের অফার. */
  offerId?: string
  /** REFERRAL notifications: open the refer screen. */
  referral?: boolean
}

/** আজকের অফার as customers (and the public landing page) see it: GET /offers. */
export interface OfferDto {
  id: string
  /** English falls back to the Bangla when staff left it blank. */
  title: Text
  body: Text | null
  service: ServiceId | null
  /** Same-origin path to the picture (versioned, so a new picture is never served from cache). */
  imageUrl: string | null
  /** YYYY-MM-DD, Bangladesh days, inclusive. */
  startsOn: string
  endsOn: string
}

/** An offer in the admin panel: GET /admin/offers. */
export interface AdminOfferDto extends OfferDto {
  titleBn: string
  titleEn: string | null
  bodyBn: string | null
  bodyEn: string | null
  isActive: boolean
  status: OfferStatus
  createdAt: string
  updatedAt: string
}

/** A banner on the customer home page: GET /home. */
export interface HomeBannerDto {
  id: string
  /** English falls back to the Bangla when staff left it blank. */
  title: Text
  body: Text | null
  /** The button's words; null uses the default "Order now". */
  cta: Text | null
  /** What the button opens; null shows no button. */
  target: HomeBannerTarget | null
  /** Same-origin path to the picture; null shows the tint alone. */
  imageUrl: string | null
}

/** A category tile on the customer home page: GET /home. */
export interface HomeCategoryDto {
  id: string
  name: Text
  tone: HomeTone
  /** Without products, a tap adds a bazar list row with this name; otherwise it only opens the form. */
  addsItem: boolean
  imageUrl: string | null
  /** Its active bazar products. With any, a tap opens the category's page (GET /products/categories/:id). */
  productCount: number
  /** How many of them are also sold পাইকারি: the tile shows under পাইকারি only with any. */
  wholesaleCount: number
}

export interface HomeSectionDto {
  heading: Text
  visible: boolean
}

/** What the customer home page shows (public, like the catalog). */
export interface HomeContentDto {
  banners: HomeBannerDto[]
  categories: HomeCategoryDto[]
  /** Each service tile's picture: an uploaded one, or else the service's usual photo. */
  serviceImages: Record<ServiceId, string>
  sections: Record<HomeSectionId, HomeSectionDto>
}

export interface AdminHomeBannerDto extends HomeBannerDto {
  titleBn: string
  titleEn: string | null
  bodyBn: string | null
  bodyEn: string | null
  ctaBn: string | null
  ctaEn: string | null
  isActive: boolean
  /** Whether the picture is an upload (removing it goes back to the built-in one, if any). */
  uploaded: boolean
}

export interface AdminHomeCategoryDto extends HomeCategoryDto {
  nameBn: string
  nameEn: string | null
  isActive: boolean
  uploaded: boolean
}

export interface AdminHomeSectionDto {
  headingBn: string
  headingEn: string | null
  visible: boolean
}

/** The whole home page for staff, hidden rows included: GET /admin/home. */
export interface AdminHomeDto {
  banners: AdminHomeBannerDto[]
  categories: AdminHomeCategoryDto[]
  serviceImages: Record<ServiceId, { url: string; uploaded: boolean }>
  sections: Record<HomeSectionId, AdminHomeSectionDto>
}

export interface NotificationDto {
  id: string
  type: NotificationType
  title: Text
  body: Text
  data: NotificationData
  readAt: string | null
  createdAt: string
}

export interface UnreadCountDto {
  count: number
}

/** GET …/notifications/push: the key browsers subscribe with, or null when push is not set up on the server. */
export interface PushKeyDto {
  publicKey: string | null
}

/** Totals for a set of orders. Revenue counts only confirmed bills (REVENUE_STATUSES). */
export interface OrderTotals {
  /** Every order, cancelled ones included. */
  orders: number
  /** Sum of confirmed bills: BOOKED, IN_PROGRESS and COMPLETED. */
  revenue: number
  completedRevenue: number
  /** revenue ÷ confirmed orders, rounded; 0 when there are none. */
  averageBill: number
  /** Cancelled ÷ every order, 0 to 1. */
  cancelledRate: number
}

/** GET /admin/orders/stats: the orders the list's filters match (status aside, so every tab has its count). */
export interface OrderStatsDto extends OrderTotals {
  byStatus: Record<OrderStatus, number>
}

/** GET /admin/customers/stats. `newInRange` counts sign-ups in the joined filter (or the last 30 days). */
export interface CustomerStatsDto {
  total: number
  active: number
  blocked: number
  ordered: number
  neverOrdered: number
  newInRange: number
  /** Reward points held by the matching customers. */
  points: number
}

/** GET /admin/audit/stats. */
export interface AuditStatsDto {
  total: number
  byActorType: Record<ActorType, number>
}

/** GET /admin/notifications/stats: the signed-in admin's inbox. */
export interface NotificationStatsDto {
  total: number
  unread: number
  today: number
}

/** GET /admin/staff/stats. */
export interface StaffStatsDto {
  total: number
  active: number
  /** Every role, with how many accounts hold it. */
  byRole: { id: string; name: Text; isSystem: boolean; count: number }[]
}

/** One of a bazar product's varieties and its price (৳) for the product's `quantity`; null leaves it to staff. For LPG, a size and the exact price of one. */
export interface ProductVariantDto {
  variety: string | null
  price: number | null
  /** LPG only. A gas's `price` is its refill's, and this a new cylinder's, full of gas; null when it isn't sold. */
  cylinderPrice?: number | null
  /** Bazar: `price` is the খুচরা one, and this the পাইকারি one for the same quantity; null when staff set none or the product isn't sold so (`wholesalePriced`). */
  wholesalePrice?: number | null
}

/**
 * A product staff set up for the bazar or medicine list: what the item box suggests as the customer
 * types (GET /products). Picking one fills the row's empty boxes. A bazar product's varieties may
 * have prices: the দর box shows the picked variety's price times the amount (`bazarLinePrice`), the
 * order line starts from it, and staff confirm every line in the quote.
 */
export interface ProductDto {
  id: string
  service: ListService
  /** English falls back to Bangla. */
  name: Text
  /** The usual quantity, e.g. "1 কেজি" or "1 পাতা"; a bazar product's prices are for this much. */
  quantity: string | null
  /** Bazar: the first variety's (app 1.0.x reads this and `price`). */
  variety: string | null
  /** Medicine. */
  company: string | null
  category: string | null
  /** Bazar: the first variety's price (৳) for `quantity`, or null. */
  price: number | null
  /** Bazar: every variety with its price, the first being the one a pick starts with. LPG: every size with its price. Empty for medicine. */
  variants: ProductVariantDto[]
  /** LPG: a gas refill or an accessory; null for the other services. */
  lpgKind: LpgKind | null
  /** The uploaded picture (versioned, public), or null. */
  imageUrl: string | null
}

export interface AdminProductDto extends ProductDto {
  nameBn: string
  nameEn: string | null
  /** Other names and spellings the search also matches ("alu, aloo"); never shown to customers. */
  keywords: string | null
  /** Bazar: the Home category tile it is listed under. */
  homeCategoryId: string | null
  homeCategoryName: Text | null
  /** Bazar: also sold পাইকারি (every bazar product is sold খুচরা). */
  wholesale: boolean
  /** Whether it has an uploaded picture. */
  uploaded: boolean
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

/** GET /products/categories/:id: a Home category's page, its active bazar products in staff's order (with `wholesale=true`, those also sold পাইকারি). */
export interface CategoryProductsDto {
  category: HomeCategoryDto
  products: ProductDto[]
}

/** An LPG product, with the other spellings the form's own search also matches (never shown). */
export interface LpgProductDto extends ProductDto {
  keywords: string | null
}

/** GET /products/lpg: everything the LPG form sells, in staff's order; every variant has a price. */
export interface LpgProductsDto {
  /** Gas companies and their sizes: refills, and new cylinders for the sizes with a `cylinderPrice`. */
  gas: LpgProductDto[]
  /** রেগুলেটর, পাইপ …, each with its own row. */
  accessories: LpgProductDto[]
}

/** GET /admin/products/categories: the Home category tiles, for the product form and the list filter. */
export interface ProductCategoryDto {
  id: string
  name: Text
  isActive: boolean
  /** All its bazar products, on or off. */
  productCount: number
}

/** GET /admin/products/stats: how many products the search matches in each service. */
export interface ProductStatsDto {
  total: number
  byService: Record<ListService, number>
}

/** GET /referrals/check: whether a code is someone's, and their first name. */
export interface ReferralCheckDto {
  valid: boolean
  name: string | null
}

/** GET /referrals/me: everything the refer screen and the forms' bills need. */
export interface ReferralSummaryDto {
  code: string
  program: ReferralProgram
  /** Friends who joined but don't count yet, and those who do. */
  pending: number
  qualified: number
  /** Rewards earned so far. */
  rewards: number
  progress: ReferralProgress
  freeDeliveries: {
    /** Ready to use; the next order with a delivery charge takes one. */
    available: number
    used: number
    /** When the first of them expires, or null when none does. */
    nextExpiresAt: string | null
  }
  /** First name of the friend who invited this customer. */
  referredBy: string | null
  /** They can still add a friend's code: no inviter and no order yet, and the program is on. */
  canClaim: boolean
}

/** GET /referrals/me/friends: a friend who joined with the customer's code. */
export interface ReferralFriendDto {
  id: string
  /** First name only. */
  name: string
  status: ReferralStatus
  joinedAt: string
  qualifiedAt: string | null
}

/** A customer in the admin referral screens; `deleted` once they deleted their account. */
export interface ReferralPersonDto {
  id: string
  name: string
  mobile: string
  deleted: boolean
}

/** GET /admin/referrals. */
export interface AdminReferralDto {
  id: string
  status: ReferralStatus
  code: string
  referrer: ReferralPersonDto
  referee: ReferralPersonDto
  /** The friend's order that made them count; null while waiting, or under the "sign-up" rule. */
  order: { id: string; code: string } | null
  /** Already part of a reward. */
  rewarded: boolean
  createdAt: string
  qualifiedAt: string | null
}

/** GET /admin/referrals/stats. `total` and `byStatus` follow the list's filters; the rest is the whole program so far. */
export interface ReferralStatsDto {
  total: number
  byStatus: Record<ReferralStatus, number>
  rewards: number
  freeDeliveries: Record<FreeDeliveryState, number>
  /** Taka of delivery charges waived on orders that weren't cancelled. */
  waived: number
  /** The five who brought the most counted friends. */
  topReferrers: (ReferralPersonDto & { qualified: number })[]
}

/** One free delivery, as staff see it. */
export interface FreeDeliveryDto {
  id: string
  source: FreeDeliverySource
  state: FreeDeliveryState
  note: string | null
  /** The staff member who gave it. */
  grantedBy: string | null
  createdAt: string
  expiresAt: string | null
  usedAt: string | null
  order: { id: string; code: string; discount: number } | null
}

/** GET /admin/customers/:id/referral. */
export interface CustomerReferralDto {
  code: string
  referredBy: (ReferralPersonDto & { status: ReferralStatus }) | null
  pending: number
  qualified: number
  rewards: number
  progress: ReferralProgress
  available: number
  /** The latest 50, newest first. */
  freeDeliveries: FreeDeliveryDto[]
}

/** GET /admin/offers/stats. */
export interface OfferStatsDto {
  total: number
  byStatus: Record<OfferStatus, number>
}

export interface DashboardTotals extends OrderTotals {
  newCustomers: number
}

/** GET /admin/dashboard. Days are YYYY-MM-DD in Bangladesh time, inclusive. */
export interface DashboardDto {
  from: string
  to: string
  /** The period of the same length just before, for the change shown on each tile. */
  previous: { from: string; to: string }
  /** Right now, whatever the period. */
  live: { needsAction: number; awaitingCustomer: number; active: number; customers: number; todayOrders: number; todayRevenue: number }
  current: DashboardTotals
  before: DashboardTotals
  byStatus: Record<OrderStatus, number>
  byService: { service: ServiceId; orders: number; revenue: number; averageBill: number }[]
  /** Each point is a day, or for periods longer than 92 days a week (starting Monday). */
  bucket: 'day' | 'week'
  series: { date: string; orders: number; revenue: number }[]
  /** By confirmed spend in the period. */
  topCustomers: { id: string; name: string; mobile: string; orders: number; revenue: number }[]
  recent: OrderSummary[]
}

/** GET /admin/dashboard/staff: what each staff member did to orders in the period (managers and up). */
export interface StaffActivityDto {
  from: string
  to: string
  rows: { id: string; name: string; role: Text; statusChanges: number; quotes: number; completed: number; total: number }[]
}

export type AuditValue = string | number | boolean | null

/**
 * One changed field in a history log entry. `field` is a key of AUDIT_FIELD_LABELS (e.g. "points",
 * "status", "item.price"); `label` names the thing when the field alone isn't enough (an item's name).
 */
export interface AuditChange {
  field: string
  label?: string
  from: AuditValue
  to: AuditValue
}

/** A history log entry: GET /admin/audit and GET /admin/orders/:id/history. */
export interface AuditLogDto {
  id: string
  action: AuditAction
  actor: {
    type: ActorType
    /** The admin's or customer's id; null for the system or a failed sign-in with an unknown mobile. */
    id: string | null
    /** As it was at the time. */
    name: string
    /** The admin's role name as it was at the time. */
    role: Text | null
  }
  entity: {
    type: AuditEntity
    id: string | null
    /** As it was at the time: "PA-1042", a customer, staff member or vehicle name. */
    label: string | null
  }
  changes: AuditChange[]
  note: string | null
  /** Extra facts for some actions: { service, total } (order placed), { sent } (announcement), { reason } (failed sign-in). */
  meta: Record<string, AuditValue>
  ip: string | null
  userAgent: string | null
  createdAt: string
}

export interface HealthDto {
  status: 'ok'
  database: 'up' | 'down'
  uptime: number
  time: string
}

/** A role as /admin/roles shows it. */
export interface RoleDto extends RoleRef {
  /** Built-in roles: super_admin, manager, operator. Null for roles made in the panel. */
  key: string | null
  description: Text | null
  /** As stored (the system role's list is ignored: it has every permission). */
  permissions: Permission[]
  staffCount: number
  createdAt: string
  updatedAt: string
}

/** The APK /app-download serves: uploaded on the System page, or the one in public/downloads/. */
export interface ApkInfoDto {
  source: 'uploaded' | 'bundled'
  /** As typed at upload (1.0.3); null for the bundled file or when left blank. */
  version: string | null
  size: number
  /** When it was uploaded, or the bundled file's modified time. */
  updatedAt: string
  /** The staff member who uploaded it. */
  uploadedBy: string | null
  /** The public download link. */
  url: string
}

/** GET /admin/system: what the System page shows. */
export interface SystemStatusDto {
  database: {
    name: string
    /** Bytes, from pg_database_size. */
    size: number
    /** The PostgreSQL server's version (17.2). */
    serverVersion: string
    /** The newest pg_dump the server can run, or null. */
    pgDumpVersion: string | null
    /** What Download backup makes: a .dump when pg_dump is as new as the server, else the app's own .sql. */
    backupFormat: BackupFormat
  }
  /** Null when there is no APK at all. */
  apk: ApkInfoDto | null
}
