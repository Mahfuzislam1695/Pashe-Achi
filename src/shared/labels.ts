import type { ActorType, AuditAction, AuditEntity, HomeSectionId, HomeTone, LpgKind, NotificationType, OrderStatus, ServiceId, Text } from './enums'
import type { Permission, PermissionModule } from './permissions'
import type { FreeDeliverySource, FreeDeliveryState, QualifyEvent, ReferralStatus } from './referral'

export const SERVICE_LABELS: Record<ServiceId, Text> = {
  bazar: { bn: 'কাঁচা বাজার', en: 'Fresh market' },
  shifting: { bn: 'বাসা বদল', en: 'House shifting' },
  medicine: { bn: 'জরুরী ঔষুধ', en: 'Emergency medicine' },
  parcel: { bn: 'পণ্য আদান প্রদান', en: 'Parcel delivery' },
  lpg: { bn: 'LPG', en: 'LPG' },
}

/** কাঁচা বাজার's two ways to buy (owner's request): a পাইকারি list needs MIN_WHOLESALE_KG in all and shows no prices. */
export const BAZAR_TYPE_LABELS: Record<'wholesale' | 'retail', Text> = {
  wholesale: { bn: 'পাইকারি', en: 'Wholesale' },
  retail: { bn: 'খুচরা', en: 'Retail' },
}

/** A bazar name with its kind, "কাঁচা বাজার - পাইকারি": an order's service, and Home's two bazar sections. */
export function withBazarType(label: Text, wholesale: boolean): Text {
  const type = BAZAR_TYPE_LABELS[wholesale ? 'wholesale' : 'retail']
  return { bn: `${label.bn} - ${type.bn}`, en: `${label.en} - ${type.en}` }
}

/** An order's service as people read it: a bazar order says which kind, "কাঁচা বাজার - পাইকারি". */
export function orderServiceLabel(order: { service: ServiceId; wholesale?: boolean | undefined }): Text {
  const service = SERVICE_LABELS[order.service]
  return order.service === 'bazar' ? withBazarType(service, !!order.wholesale) : service
}

/** The services' short names in the phone's bottom menu (owner's mockup: কাঁচা বাজার · বাসা-বদল · মেডিসিন · পার্সেল; LPG joined later). */
export const SERVICE_NAV_LABELS: Record<ServiceId, Text> = {
  bazar: { bn: 'কাঁচা বাজার', en: 'Bazar' },
  shifting: { bn: 'বাসা-বদল', en: 'Shifting' },
  medicine: { bn: 'মেডিসিন', en: 'Medicine' },
  parcel: { bn: 'পার্সেল', en: 'Parcel' },
  lpg: { bn: 'LPG', en: 'LPG' },
}

/** Other words a customer may search a service by on Home, besides its name. */
export const SERVICE_KEYWORDS: Partial<Record<ServiceId, Text[]>> = {
  lpg: [
    { bn: 'এলপিজি', en: 'gas' },
    { bn: 'গ্যাস', en: 'cylinder' },
    { bn: 'সিলিন্ডার', en: 'regulator' },
    { bn: 'রেগুলেটর', en: 'refill' },
  ],
}

export const LPG_KIND_LABELS: Record<LpgKind, Text> = {
  GAS: { bn: 'গ্যাস কোম্পানি', en: 'Gas company' },
  ACCESSORY: { bn: 'সরঞ্জাম', en: 'Accessory' },
}

/** An LPG line that is a new cylinder, not a refill of the customer's own (owner's wording: its price includes the gas). */
export const NEW_CYLINDER_LABEL: Text = { bn: 'নতুন সিলিন্ডার + গ্যাস', en: 'New cylinder + gas' }

export const ORDER_STATUS_LABELS: Record<OrderStatus, Text> = {
  PENDING: { bn: 'অপেক্ষমাণ', en: 'Pending' },
  QUOTED: { bn: 'দাম জানানো হয়েছে', en: 'Price sent' },
  BOOKED: { bn: 'বুক করা হয়েছে', en: 'Booked' },
  IN_PROGRESS: { bn: 'চলমান', en: 'In progress' },
  COMPLETED: { bn: 'সম্পন্ন', en: 'Completed' },
  CANCELLED: { bn: 'বাতিল', en: 'Cancelled' },
}

/**
 * The three roles staff had before roles became editable, by the value history entries from then
 * stored (a STAFF_* entry's role field). The roles migration created a role with each of these names.
 */
export const LEGACY_ROLE_NAMES: Record<string, Text> = {
  SUPER_ADMIN: { bn: 'সুপার অ্যাডমিন', en: 'Super admin' },
  MANAGER: { bn: 'ম্যানেজার', en: 'Manager' },
  OPERATOR: { bn: 'অপারেটর', en: 'Operator' },
}

export const PERMISSION_MODULE_LABELS: Record<PermissionModule, Text> = {
  dashboard: { bn: 'ড্যাশবোর্ড', en: 'Dashboard' },
  orders: { bn: 'অর্ডার', en: 'Orders' },
  customers: { bn: 'গ্রাহক', en: 'Customers' },
  catalog: { bn: 'ক্যাটালগ', en: 'Catalog' },
  offers: { bn: 'আজকের অফার', en: "Today's offers" },
  referrals: { bn: 'রেফার ও শেয়ার', en: 'Refer & share' },
  home: { bn: 'হোম পেজ', en: 'Home page' },
  notifications: { bn: 'নোটিফিকেশন', en: 'Notifications' },
  history: { bn: 'ইতিহাস', en: 'History' },
  staff: { bn: 'স্টাফ', en: 'Staff' },
  roles: { bn: 'রোল ও অনুমতি', en: 'Roles & permissions' },
  system: { bn: 'সিস্টেম', en: 'System' },
}

/** Each permission's checkbox label and a line on what it allows. */
export const PERMISSION_LABELS: Record<Permission, { label: Text; hint: Text }> = {
  'dashboard.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'সংখ্যা, চার্ট ও সাম্প্রতিক অর্ডার', en: 'Numbers, charts and recent orders' } },
  'dashboard.staff_activity': { label: { bn: 'স্টাফের কাজ', en: 'Staff activity' }, hint: { bn: 'কোন স্টাফ কতগুলো অর্ডারে কাজ করেছেন', en: 'How much each staff member did to orders' } },
  'orders.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'অর্ডারের তালিকা, বিবরণ, প্রেসক্রিপশন ও ইতিহাস', en: 'Order list, details, prescriptions and history' } },
  'orders.update_status': { label: { bn: 'অবস্থা বদল', en: 'Change status' }, hint: { bn: 'বুক, চলমান, সম্পন্ন বা বাতিল করা', en: 'Book, start, complete or cancel orders' } },
  'orders.send_price': { label: { bn: 'দাম পাঠানো', en: 'Send price' }, hint: { bn: 'বাজার, ঔষুধ ও বাসা বদলের দাম দেওয়া', en: 'Price bazar, medicine and shifting orders' } },
  'customers.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'গ্রাহকের তালিকা ও বিবরণ', en: 'Customer list and details' } },
  'customers.block': { label: { bn: 'বন্ধ/চালু', en: 'Block' }, hint: { bn: 'গ্রাহককে বন্ধ বা আবার চালু করা', en: 'Block or unblock a customer' } },
  'customers.edit_points': { label: { bn: 'পয়েন্ট বদল', en: 'Edit points' }, hint: { bn: 'গ্রাহকের পয়েন্ট সেট করা', en: "Set a customer's reward points" } },
  'catalog.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'দাম, গাড়ী, ডেলিভারির ধরন, পণ্য, সাপোর্ট লাইন ও ডেলিভারির সময়', en: 'Pricing, vehicles, delivery types, products, support line and delivery hours' } },
  'catalog.edit': { label: { bn: 'এডিট', en: 'Edit' }, hint: { bn: 'দাম, গাড়ী, ডেলিভারির ধরন, পণ্য, সাপোর্ট লাইন ও ডেলিভারির সময় বদলানো', en: 'Change pricing, vehicles, delivery types, products, support line and delivery hours' } },
  'catalog.customer_signin': { label: { bn: 'গ্রাহকের লগইন', en: 'Customer sign-in' }, hint: { bn: 'গ্রাহকের পাসওয়ার্ড লাগবে কিনা', en: 'Whether customers need a password' } },
  'offers.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'সব অফার', en: 'Every offer' } },
  'offers.create': { label: { bn: 'নতুন', en: 'Create' }, hint: { bn: 'নতুন অফার দেওয়া', en: 'Post a new offer' } },
  'offers.edit': { label: { bn: 'এডিট', en: 'Edit' }, hint: { bn: 'অফার ও ছবি বদলানো', en: 'Change an offer and its picture' } },
  'offers.delete': { label: { bn: 'মুছে ফেলা', en: 'Delete' }, hint: { bn: 'অফার মুছে ফেলা', en: 'Delete an offer' } },
  'offers.notify': { label: { bn: 'গ্রাহকদের জানানো', en: 'Notify customers' }, hint: { bn: 'সব গ্রাহককে অফারের নোটিফিকেশন পাঠানো', en: 'Send an offer to every customer' } },
  'referrals.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'কে কাকে এনেছেন, পুরস্কার ও ফ্রি ডেলিভারি', en: 'Who brought whom, rewards and free deliveries' } },
  'referrals.edit': { label: { bn: 'নিয়ম বদল', en: 'Edit rules' }, hint: { bn: 'কতজনে কত ফ্রি ডেলিভারি, কখন গোনা হবে', en: 'How many friends earn how many free deliveries, and when they count' } },
  'referrals.grant': { label: { bn: 'ফ্রি ডেলিভারি দেওয়া', en: 'Give free deliveries' }, hint: { bn: 'গ্রাহককে ফ্রি ডেলিভারি দেওয়া বা ফেরত নেওয়া', en: 'Give a customer free deliveries, or take back unused ones' } },
  'home.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'হোম পেজের ব্যানার, ক্যাটাগরি ও ছবি', en: 'The home page banners, categories and photos' } },
  'home.edit': { label: { bn: 'এডিট', en: 'Edit' }, hint: { bn: 'গ্রাহকের হোম পেজ বদলানো', en: "Change the customer's home page" } },
  'notifications.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'নিজের ইনবক্স ও নতুন অর্ডারের খবর', en: 'Own inbox and new order alerts' } },
  'notifications.broadcast': { label: { bn: 'ঘোষণা পাঠানো', en: 'Broadcast' }, hint: { bn: 'সব গ্রাহকের কাছে ঘোষণা', en: 'Announcements to every customer' } },
  'history.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'কে, কখন, কী বদলেছেন: পুরো ইতিহাস', en: 'The full log of who changed what' } },
  'staff.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'স্টাফের তালিকা', en: 'Staff list' } },
  'staff.create': { label: { bn: 'নতুন', en: 'Create' }, hint: { bn: 'নতুন স্টাফ যোগ করা', en: 'Add staff' } },
  'staff.edit': { label: { bn: 'এডিট', en: 'Edit' }, hint: { bn: 'রোল বদল, চালু বা বন্ধ করা', en: 'Change role, enable or disable' } },
  'staff.reset_password': { label: { bn: 'পাসওয়ার্ড রিসেট', en: 'Reset password' }, hint: { bn: 'স্টাফের নতুন পাসওয়ার্ড দেওয়া', en: "Set a staff member's new password" } },
  'roles.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'রোলগুলো আর কোনটায় কী করা যায়', en: 'See the roles and what each allows' } },
  'roles.create': { label: { bn: 'নতুন', en: 'Create' }, hint: { bn: 'নতুন রোল বানানো, শুধু নিজের অনুমতিগুলো দিয়ে', en: 'Make roles, with permissions you hold yourself' } },
  'roles.edit': { label: { bn: 'এডিট', en: 'Edit' }, hint: { bn: 'অন্য রোল বদলানো, শুধু নিজের অনুমতিগুলো', en: 'Change other roles, only permissions you hold yourself' } },
  'roles.delete': { label: { bn: 'মুছে ফেলা', en: 'Delete' }, hint: { bn: 'যে রোলে কোনো স্টাফ নেই তা মুছে ফেলা', en: 'Delete roles no staff member holds' } },
  'system.view': { label: { bn: 'দেখা', en: 'View' }, hint: { bn: 'ডেটাবেসের আকার আর এখনকার অ্যাপ (APK)', en: 'The database size and the current app (APK)' } },
  'system.backup': {
    label: { bn: 'ব্যাকআপ', en: 'Backup' },
    hint: { bn: 'পুরো ডেটাবেসের ব্যাকআপ ডাউনলোড; এতে সব গ্রাহকের তথ্য থাকে', en: "Download a full database backup; it holds every customer's data" },
  },
  'system.apk': { label: { bn: 'অ্যাপ (APK)', en: 'App (APK)' }, hint: { bn: 'ওয়েবসাইটের APK আপলোড বা সরানো', en: "Upload or remove the website's APK" } },
}

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, Text> = {
  ORDER_CREATED: { bn: 'নতুন অর্ডার', en: 'New order' },
  ORDER_STATUS: { bn: 'অর্ডারের অবস্থা', en: 'Order status' },
  ORDER_BILL: { bn: 'বিল আপডেট', en: 'Bill update' },
  ANNOUNCEMENT: { bn: 'ঘোষণা', en: 'Announcement' },
  OFFER: { bn: 'আজকের অফার', en: "Today's offer" },
  REFERRAL: { bn: 'রেফার ও ফ্রি ডেলিভারি', en: 'Referrals and free deliveries' },
}

export const ACTOR_TYPE_LABELS: Record<ActorType, Text> = {
  CUSTOMER: { bn: 'গ্রাহক', en: 'Customer' },
  ADMIN: { bn: 'স্টাফ', en: 'Staff' },
  SYSTEM: { bn: 'সিস্টেম', en: 'System' },
}

export const AUDIT_ENTITY_LABELS: Record<AuditEntity, Text> = {
  ORDER: { bn: 'অর্ডার', en: 'Orders' },
  CUSTOMER: { bn: 'গ্রাহক', en: 'Customers' },
  STAFF: { bn: 'স্টাফ', en: 'Staff' },
  PRICING: { bn: 'দাম', en: 'Pricing' },
  VEHICLE: { bn: 'গাড়ী', en: 'Vehicles' },
  SUPPORT: { bn: 'সাপোর্ট লাইন', en: 'Support line' },
  ANNOUNCEMENT: { bn: 'ঘোষণা', en: 'Announcements' },
  DELIVERY_HOURS: { bn: 'ডেলিভারির সময় সূচী', en: 'Delivery hours' },
  OFFER: { bn: 'অফার', en: 'Offers' },
  CUSTOMER_AUTH: { bn: 'গ্রাহকের লগইন', en: 'Customer sign-in' },
  ROLE: { bn: 'রোল', en: 'Roles' },
  SYSTEM: { bn: 'সিস্টেম', en: 'System' },
  HOME: { bn: 'হোম পেজ', en: 'Home page' },
  DELIVERY_OPTION: { bn: 'ডেলিভারির ধরন', en: 'Delivery types' },
  PRODUCT: { bn: 'পণ্য', en: 'Products' },
  REFERRAL: { bn: 'রেফার ও শেয়ার', en: 'Refer & share' },
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, Text> = {
  CUSTOMER_SIGNED_UP: { bn: 'সাইন আপ', en: 'Signed up' },
  CUSTOMER_PROFILE_UPDATED: { bn: 'প্রোফাইল আপডেট', en: 'Profile updated' },
  CUSTOMER_PASSWORD_CHANGED: { bn: 'পাসওয়ার্ড বদল', en: 'Password changed' },
  CUSTOMER_BLOCKED: { bn: 'গ্রাহক বন্ধ', en: 'Customer blocked' },
  CUSTOMER_UNBLOCKED: { bn: 'গ্রাহক চালু', en: 'Customer unblocked' },
  CUSTOMER_POINTS_CHANGED: { bn: 'পয়েন্ট বদল', en: 'Points changed' },
  ORDER_CREATED: { bn: 'নতুন অর্ডার', en: 'Order placed' },
  ORDER_STATUS_CHANGED: { bn: 'অবস্থা বদল', en: 'Status changed' },
  ORDER_BILL_UPDATED: { bn: 'বিল সংশোধন', en: 'Bill corrected' },
  PRICING_UPDATED: { bn: 'দাম আপডেট', en: 'Pricing updated' },
  VEHICLE_CREATED: { bn: 'নতুন গাড়ী', en: 'Vehicle added' },
  VEHICLE_UPDATED: { bn: 'গাড়ী আপডেট', en: 'Vehicle updated' },
  SUPPORT_UPDATED: { bn: 'সাপোর্ট লাইন আপডেট', en: 'Support line updated' },
  STAFF_CREATED: { bn: 'নতুন স্টাফ', en: 'Staff added' },
  STAFF_UPDATED: { bn: 'স্টাফ আপডেট', en: 'Staff updated' },
  STAFF_PASSWORD_RESET: { bn: 'স্টাফের পাসওয়ার্ড রিসেট', en: 'Staff password reset' },
  ADMIN_SIGNED_IN: { bn: 'সাইন ইন', en: 'Signed in' },
  ADMIN_SIGN_IN_FAILED: { bn: 'সাইন ইন ব্যর্থ', en: 'Sign-in failed' },
  ADMIN_SIGNED_OUT: { bn: 'সাইন আউট', en: 'Signed out' },
  ADMIN_PASSWORD_CHANGED: { bn: 'নিজের পাসওয়ার্ড বদল', en: 'Own password changed' },
  ANNOUNCEMENT_SENT: { bn: 'ঘোষণা পাঠানো', en: 'Announcement sent' },
  DELIVERY_HOURS_UPDATED: { bn: 'ডেলিভারির সময় আপডেট', en: 'Delivery hours updated' },
  // ADDED and DELETED are from the time of saved places; kept for the history they wrote.
  CUSTOMER_LOCATION_ADDED: { bn: 'লোকেশন সেভ', en: 'Location saved' },
  CUSTOMER_LOCATION_UPDATED: { bn: 'লোকেশন আপডেট', en: 'Location updated' },
  CUSTOMER_LOCATION_DELETED: { bn: 'লোকেশন মুছে ফেলা', en: 'Location deleted' },
  OFFER_CREATED: { bn: 'নতুন অফার', en: 'Offer added' },
  OFFER_UPDATED: { bn: 'অফার আপডেট', en: 'Offer updated' },
  OFFER_DELETED: { bn: 'অফার মুছে ফেলা', en: 'Offer deleted' },
  OFFER_ANNOUNCED: { bn: 'অফারের নোটিফিকেশন', en: 'Offer announced' },
  CUSTOMER_AUTH_UPDATED: { bn: 'গ্রাহকের লগইন বদল', en: 'Customer sign-in changed' },
  ROLE_CREATED: { bn: 'নতুন রোল', en: 'Role added' },
  ROLE_UPDATED: { bn: 'রোল আপডেট', en: 'Role updated' },
  ROLE_DELETED: { bn: 'রোল মুছে ফেলা', en: 'Role deleted' },
  CUSTOMER_DELETED: { bn: 'অ্যাকাউন্ট মুছে ফেলা', en: 'Account deleted' },
  SYSTEM_BACKUP_DOWNLOADED: { bn: 'ডেটাবেস ব্যাকআপ ডাউনলোড', en: 'Database backup downloaded' },
  APK_UPLOADED: { bn: 'নতুন APK আপলোড', en: 'APK uploaded' },
  APK_REMOVED: { bn: 'আপলোড করা APK সরানো', en: 'Uploaded APK removed' },
  HOME_CREATED: { bn: 'হোম পেজে নতুন যোগ', en: 'Added to the home page' },
  HOME_UPDATED: { bn: 'হোম পেজ আপডেট', en: 'Home page updated' },
  HOME_DELETED: { bn: 'হোম পেজ থেকে মুছে ফেলা', en: 'Removed from the home page' },
  DELIVERY_OPTION_CREATED: { bn: 'নতুন ডেলিভারির ধরন', en: 'Delivery type added' },
  DELIVERY_OPTION_UPDATED: { bn: 'ডেলিভারির ধরন আপডেট', en: 'Delivery type updated' },
  DELIVERY_OPTION_DELETED: { bn: 'ডেলিভারির ধরন মুছে ফেলা', en: 'Delivery type deleted' },
  PRODUCT_CREATED: { bn: 'নতুন পণ্য', en: 'Product added' },
  PRODUCT_UPDATED: { bn: 'পণ্য আপডেট', en: 'Product updated' },
  PRODUCT_DELETED: { bn: 'পণ্য মুছে ফেলা', en: 'Product deleted' },
  REFERRAL_SETTINGS_UPDATED: { bn: 'রেফারের নিয়ম বদল', en: 'Referral rules changed' },
  REFERRAL_JOINED: { bn: 'রেফার কোডে যোগ দিয়েছেন', en: 'Joined with a referral code' },
  REFERRAL_QUALIFIED: { bn: 'রেফার গোনা হয়েছে', en: 'Referral counted' },
  REFERRAL_REWARDED: { bn: 'রেফারের পুরস্কার', en: 'Referral reward earned' },
  FREE_DELIVERY_GRANTED: { bn: 'ফ্রি ডেলিভারি দেওয়া', en: 'Free delivery given' },
  FREE_DELIVERY_REVOKED: { bn: 'ফ্রি ডেলিভারি ফেরত নেওয়া', en: 'Free delivery taken back' },
}

/** When a friend counts, as the settings card and the refer screen name it. */
export const QUALIFY_EVENT_LABELS: Record<QualifyEvent, Text> = {
  signup: { bn: 'সাইন আপ করলেই', en: 'When they sign up' },
  booked: { bn: 'প্রথম অর্ডার বুক হলে', en: 'When their first order is booked' },
  completed: { bn: 'প্রথম অর্ডার ডেলিভারি হলে', en: 'When their first order is delivered' },
}

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, Text> = {
  PENDING: { bn: 'অপেক্ষায়', en: 'Waiting' },
  QUALIFIED: { bn: 'গোনা হয়েছে', en: 'Counted' },
}

export const FREE_DELIVERY_SOURCE_LABELS: Record<FreeDeliverySource, Text> = {
  REFERRAL_REWARD: { bn: 'রেফারের পুরস্কার', en: 'Referral reward' },
  WELCOME: { bn: 'কোডে যোগ দেওয়ার উপহার', en: 'Joining gift' },
  STAFF: { bn: 'স্টাফ দিয়েছেন', en: 'Given by staff' },
}

export const FREE_DELIVERY_STATE_LABELS: Record<FreeDeliveryState, Text> = {
  available: { bn: 'আছে', en: 'Available' },
  used: { bn: 'ব্যবহার হয়েছে', en: 'Used' },
  expired: { bn: 'মেয়াদ শেষ', en: 'Expired' },
}

/** A bill's delivery charge waived by a free delivery. */
export const FREE_DELIVERY_LABEL: Text = { bn: 'ফ্রি ডেলিভারি', en: 'Free delivery' }

/** Names of the fields a history entry can show as "before → after". Pricing names match the Catalog page. */
export const AUDIT_FIELD_LABELS: Record<string, Text> = {
  version: { bn: 'ভার্সন', en: 'Version' },
  bazarShoppingFee: { bn: 'বাজার ক্রয় বাবদ মজুরী', en: 'Bazar shopping fee' },
  bazarDeliveryFee: { bn: 'বাজার ডেলিভারী খরচ', en: 'Bazar delivery charge' },
  medicineDeliveryFee: { bn: 'ঔষুধ ডেলিভারী চার্জ', en: 'Medicine delivery charge' },
  parcelDeliveryFee: { bn: 'পার্সেল ডেলিভারী খরচ', en: 'Parcel delivery charge' },
  wagePerLabourer: { bn: 'লেবার জনপ্রতি মজুরী', en: 'Wage per labourer' },
  loadingRatePerFloor: { bn: 'প্রতি ফ্লোর (loading)', en: 'Per floor (loading)' },
  unloadingRatePerFloor: { bn: 'প্রতি ফ্লোর (unloading)', en: 'Per floor (unloading)' },
  nameBn: { bn: 'বাংলা নাম', en: 'Name (Bangla)' },
  nameEn: { bn: 'ইংরেজি নাম', en: 'Name (English)' },
  rate: { bn: 'রেট', en: 'Rate' },
  sortOrder: { bn: 'ক্রম', en: 'Order' },
  isActive: { bn: 'চালু', en: 'Active' },
  phone: { bn: 'কল নম্বর', en: 'Call number' },
  whatsapp: { bn: 'WhatsApp লিংক', en: 'WhatsApp link' },
  password: { bn: 'গ্রাহকের পাসওয়ার্ড', en: 'Customer password' },
  bazarHours: { bn: 'কাঁচা বাজারের সময়', en: 'Fresh market hours' },
  shiftingHours: { bn: 'বাসা বদলের সময়', en: 'House shifting hours' },
  medicineHours: { bn: 'জরুরী ঔষুধের সময়', en: 'Emergency medicine hours' },
  parcelHours: { bn: 'পণ্য আদান প্রদানের সময়', en: 'Parcel delivery hours' },
  lpgHours: { bn: 'LPG-এর সময়', en: 'LPG hours' },
  lpgKind: { bn: 'LPG পণ্যের ধরন', en: 'LPG product type' },
  name: { bn: 'নাম', en: 'Name' },
  mobile: { bn: 'মোবাইল', en: 'Mobile' },
  location: { bn: 'লোকেশন', en: 'Location' },
  locationDetails: { bn: 'বাসা/ফ্ল্যাট, রোড', en: 'House, flat, road' },
  locationLat: { bn: 'অক্ষাংশ', en: 'Latitude' },
  locationLng: { bn: 'দ্রাঘিমাংশ', en: 'Longitude' },
  label: { bn: 'লোকেশনের নাম', en: 'Location name' },
  address: { bn: 'ঠিকানা', en: 'Address' },
  lat: { bn: 'অক্ষাংশ', en: 'Latitude' },
  lng: { bn: 'দ্রাঘিমাংশ', en: 'Longitude' },
  isDefault: { bn: 'ডিফল্ট', en: 'Default' },
  lang: { bn: 'ভাষা', en: 'Language' },
  isBlocked: { bn: 'বন্ধ', en: 'Blocked' },
  points: { bn: 'পয়েন্ট', en: 'Points' },
  role: { bn: 'রোল', en: 'Role' },
  permissions: { bn: 'অনুমতি', en: 'Permissions' },
  'permission.added': { bn: 'অনুমতি দেওয়া', en: 'Permission given' },
  'permission.removed': { bn: 'অনুমতি সরানো', en: 'Permission taken away' },
  descriptionBn: { bn: 'বিবরণ (বাংলা)', en: 'Description (Bangla)' },
  descriptionEn: { bn: 'বিবরণ (ইংরেজি)', en: 'Description (English)' },
  status: { bn: 'অবস্থা', en: 'Status' },
  'item.price': { bn: 'দাম', en: 'Price' },
  'item.added': { bn: 'নতুন লাইন', en: 'Line added' },
  'item.removed': { bn: 'লাইন বাদ', en: 'Line removed' },
  serviceFee: { bn: 'বাজার ক্রয় বাবদ মজুরী', en: 'Shopping fee' },
  vehicleRate: { bn: 'গাড়ী ভাড়া', en: 'Vehicle rent' },
  deliveryFee: { bn: 'ডেলিভারী খরচ', en: 'Delivery charge' },
  titleBn: { bn: 'শিরোনাম (বাংলা)', en: 'Title (Bangla)' },
  titleEn: { bn: 'শিরোনাম (ইংরেজি)', en: 'Title (English)' },
  bodyBn: { bn: 'বিবরণ (বাংলা)', en: 'Details (Bangla)' },
  bodyEn: { bn: 'বিবরণ (ইংরেজি)', en: 'Details (English)' },
  service: { bn: 'সেবা', en: 'Service' },
  startsOn: { bn: 'শুরু', en: 'Starts' },
  endsOn: { bn: 'শেষ', en: 'Ends' },
  image: { bn: 'ছবি', en: 'Picture' },
  ctaBn: { bn: 'বাটনের লেখা (বাংলা)', en: 'Button text (Bangla)' },
  ctaEn: { bn: 'বাটনের লেখা (ইংরেজি)', en: 'Button text (English)' },
  target: { bn: 'বাটন যেখানে নেবে', en: 'Button opens' },
  tone: { bn: 'রং', en: 'Colour' },
  addsItem: { bn: 'বাজারের লিস্টে যোগ হয়', en: 'Adds to the bazar list' },
  order: { bn: 'ক্রম', en: 'Order' },
  categories: { bn: 'ক্যাটাগরি অংশ', en: 'Categories section' },
  services: { bn: 'সেবা অংশ', en: 'Services section' },
  offers: { bn: 'অফার অংশ', en: 'Offers section' },
  total: { bn: 'মোট বিল', en: 'Total' },
  fee: { bn: 'চার্জ', en: 'Charge' },
  asap: { bn: 'এখনই ডেলিভারি', en: 'As soon as possible' },
  quantity: { bn: 'পরিমাণ', en: 'Quantity' },
  variety: { bn: 'জাত বা ধরণ', en: 'Variety / type' },
  company: { bn: 'কোম্পানী', en: 'Company' },
  category: { bn: 'ক্যাটাগরি', en: 'Category' },
  keywords: { bn: 'অন্য নাম/বানান', en: 'Other names / spellings' },
  price: { bn: 'দর', en: 'Price' },
  variants: { bn: 'জাত ও দর', en: 'Varieties and prices' },
  homeCategory: { bn: 'বাজারের ক্যাটাগরি', en: 'Bazar category' },
  wholesale: { bn: 'পাইকারিতে বিক্রি', en: 'Sold wholesale' },
  enabled: { bn: 'রেফার চালু', en: 'Refer & share on' },
  referralsNeeded: { bn: 'কতজন বন্ধু লাগবে', en: 'Friends needed' },
  rewardDeliveries: { bn: 'পুরস্কারে ফ্রি ডেলিভারি', en: 'Free deliveries per reward' },
  repeat: { bn: 'বারবার পাওয়া যায়', en: 'Can be earned again' },
  qualifyOn: { bn: 'কখন গোনা হবে', en: 'When a friend counts' },
  friendDeliveries: { bn: 'নতুন বন্ধুর ফ্রি ডেলিভারি', en: "New friend's free deliveries" },
  maxDiscount: { bn: 'সর্বোচ্চ ছাড়', en: 'Most taka waived' },
  expiryDays: { bn: 'মেয়াদ (দিন)', en: 'Expires after (days)' },
  freeDeliveryServices: { bn: 'যেসব সেবায় চলবে', en: 'Services it works on' },
  freeDeliveries: { bn: 'ফ্রি ডেলিভারি', en: 'Free deliveries' },
  referredBy: { bn: 'যিনি এনেছেন', en: 'Referred by' },
  deliveryDiscount: { bn: 'ফ্রি ডেলিভারির ছাড়', en: 'Free delivery discount' },
}

/** Each category tile colour's name, for the admin panel. */
export const HOME_TONE_LABELS: Record<HomeTone, Text> = {
  blue: { bn: 'নীল', en: 'Blue' },
  coral: { bn: 'লাল', en: 'Coral' },
  green: { bn: 'সবুজ', en: 'Green' },
  orange: { bn: 'কমলা', en: 'Orange' },
  violet: { bn: 'বেগুনি', en: 'Violet' },
  neutral: { bn: 'ধূসর', en: 'Grey' },
}

/** The headings the home page shows until staff change them. */
export const DEFAULT_HOME_SECTIONS: Record<HomeSectionId, Text> = {
  categories: { bn: 'কাঁচা বাজার', en: 'Fresh market' },
  services: { bn: 'আমাদের সেবা', en: 'Our services' },
  offers: { bn: 'আজকের বিশেষ অফার', en: "Today's special offers" },
}
