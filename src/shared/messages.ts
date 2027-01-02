import type { Text } from './enums'

/**
 * Every user-facing error, keyed by a stable code. Zod schemas use these codes as their
 * messages, the API returns them as `code`, and both front ends show `MESSAGES[code]`.
 * The service-form texts are the exact wording of the paper-sketch screens.
 */
export const MESSAGES = {
  'schedule.required': { bn: 'ডেলিভারি তারিখ ও টাইম দিন।', en: 'Choose the delivery date and time.' },
  'schedule.past': { bn: 'আজ বা পরের কোনো তারিখ দিন।', en: 'Choose today or a later date.' },
  'bazar.rows': { bn: 'প্রতিটি লাইনে বাজারের নাম ও পরিমাণ লিখুন।', en: 'Fill in the item and quantity in each row.' },
  'bazar.details': { bn: 'ঠিকানা, মোবাইল নম্বর ও অন্তত একটি বাজারের লাইন দিন।', en: 'Add your address, mobile number and at least one item.' },
  'bazar.place_name': { bn: 'দোকান, প্রতিষ্ঠান বা বাসার নাম দিন।', en: 'Enter the name of the shop, organisation or house.' },
  'bazar.wholesale_min': {
    bn: 'পাইকারিতে মোট অন্তত ১০ কেজি লাগবে। পরিমাণ কেজিতে লিখুন (যেমন 10 কেজি)।',
    en: 'A wholesale order needs at least 10 kg in all. Write the amounts in kg (like 10 kg).',
  },
  'shifting.areas': { bn: 'Loading Area ও Unloading Area দিন।', en: 'Add the loading and unloading areas.' },
  'shifting.vehicle': { bn: 'একটি গাড়ী বেছে নিন।', en: 'Choose a vehicle.' },
  'shifting.schedule_required': { bn: 'শিফটিং এর তারিখ ও সময় দিন।', en: 'Choose the shifting date and time.' },
  'shifting.numbers':{ bn: 'লেবার ও ফ্লোর সংখ্যা সঠিকভাবে দিন।', en: 'Enter valid numbers of labourers and floors.' },
  'medicine.rows': { bn: 'প্রতিটি লাইনের সব ঘর পূরণ করুন।', en: 'Fill every box in each row.' },
  'medicine.details': {
    bn: 'ঠিকানা, মোবাইল নম্বর এবং প্রেসক্রিপশন বা অন্তত একটি ঔষুধের লাইন দিন।',
    en: 'Add the address, mobile number, and a prescription or at least one medicine.',
  },
  'parcel.details': { bn: 'পণ্যের নাম, দুই ঠিকানা ও গ্রহীতার মোবাইল নম্বর দিন।', en: "Add the product name, both addresses and the receiver's mobile." },
  'lpg.items': { bn: 'প্রতিটি লাইনে গ্যাস ও সংখ্যা (১ থেকে ২০) দিন।', en: 'Choose the gas and how many (1 to 20) in each row.' },
  'lpg.details': { bn: 'ঠিকানা, মোবাইল নম্বর ও অন্তত একটি গ্যাস বা সরঞ্জাম দিন।', en: 'Add your address, mobile number and at least one gas or accessory.' },
  'lpg.unavailable': { bn: 'একটি পণ্য এখন পাওয়া যাচ্ছে না। তালিকা আপডেট হয়েছে, দেখে আবার দিন।', en: 'One of the items is not available right now. The list is updated; please check it and try again.' },
  'lpg.price_changed': { bn: 'দাম বদলেছে। নতুন বিল দেখে আবার অর্ডার করুন।', en: 'The price has changed. Check the new bill, then order again.' },
  'auth.signup': { bn: 'নাম ও মোবাইল নম্বর দিন।', en: 'Enter your name and mobile number.' },
  'auth.login': { bn: 'মোবাইল নম্বর দিন।', en: 'Enter your mobile number.' },
  'auth.no_account': { bn: 'এই নম্বরে কোনো অ্যাকাউন্ট নেই। সাইন আপ করুন।', en: 'No account with this number. Please sign up.' },
  'auth.invalid': { bn: 'মোবাইল নম্বর বা পাসওয়ার্ড ভুল।', en: 'Wrong mobile number or password.' },
  'auth.blocked': { bn: 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। সাপোর্টে যোগাযোগ করুন।', en: 'Your account is blocked. Please contact support.' },
  'auth.required': { bn: 'আবার লগইন করুন।', en: 'Please log in again.' },
  'mobile.invalid': { bn: 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।', en: 'Enter a valid mobile number (01XXXXXXXXX).' },
  'mobile.taken': { bn: 'এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট আছে।', en: 'An account with this mobile number already exists.' },
  'password.required': { bn: 'পাসওয়ার্ড দিন।', en: 'Enter your password.' },
  'password.short': { bn: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।', en: 'Password must be at least 6 characters.' },
  'password.wrong': { bn: 'বর্তমান পাসওয়ার্ড ভুল।', en: 'The current password is wrong.' },
  'profile.name': { bn: 'নাম দিন।', en: 'Enter your name.' },
  'profile.mobile': { bn: 'মোবাইল নম্বর দিন।', en: 'Enter your mobile number.' },
  'location.address': { bn: 'ঠিকানা লিখুন।', en: 'Enter the address.' },
  'upload.type': { bn: 'শুধু ছবি বা PDF দিন।', en: 'Only a photo or PDF is allowed.' },
  'upload.size': { bn: 'ফাইল ৫ MB-এর বেশি হতে পারবে না।', en: 'The file must be 5 MB or smaller.' },
  'upload.missing': { bn: 'প্রেসক্রিপশন ফাইল পাওয়া যায়নি, আবার এড করুন।', en: 'The prescription file was not found. Please add it again.' },
  'order.not_cancellable': { bn: 'বুক হয়ে যাওয়া অর্ডার বাতিল করা যাবে না।', en: 'This order can no longer be cancelled.' },
  'order.bad_transition': { bn: 'এই অবস্থায় পরিবর্তন করা যাবে না।', en: 'The order cannot move to that status.' },
  'order.bill_locked': { bn: 'গ্রাহক কনফার্ম করার পর দাম আর বদলানো যাবে না।', en: 'Prices are locked once the customer has confirmed.' },
  'order.quote_changed': { bn: 'দাম বদলানো হয়েছে। নতুন দাম দেখে আবার কনফার্ম করুন।', en: 'The price has changed. Check the new price and confirm again.' },
  'quote.items': { bn: 'প্রতিটি লাইনে নাম, পরিমাণ ও দাম দিন।', en: 'Give every line a name, quantity and price.' },
  'quote.fees': { bn: 'মজুরী ও ডেলিভারী খরচ সঠিক অঙ্কে দিন (ঔষুধে মজুরী নেই)।', en: 'Enter valid amounts for the shopping fee and delivery charge (medicine has no shopping fee).' },
  'quote.vehicle': { bn: 'গাড়ী ভাড়া সঠিক অঙ্কে দিন।', en: 'Enter a valid vehicle rent.' },
  'push.endpoint': { bn: 'এই ব্রাউজারে নোটিফিকেশন চালু করা যাচ্ছে না।', en: "Notifications can't be turned on in this browser." },
  'account.active_orders': { bn: 'চলমান অর্ডার শেষ বা বাতিল হলে তারপর অ্যাকাউন্ট মুছতে পারবেন।', en: 'Finish or cancel your running orders first, then delete your account.' },
  'offer.title': { bn: 'অফারের শিরোনাম দিন।', en: 'Enter a title for the offer.' },
  'offer.dates': { bn: 'শুরু ও শেষের তারিখ দিন; শেষ তারিখ শুরুর আগে হতে পারবে না।', en: 'Give a start and end date; the end cannot be before the start.' },
  'home.title': { bn: 'ব্যানারের শিরোনাম দিন।', en: 'Enter a title for the banner.' },
  'home.name': { bn: 'ক্যাটাগরির নাম দিন।', en: 'Enter a name for the category.' },
  'home.heading': { bn: 'প্রতিটি অংশের শিরোনাম দিন।', en: 'Enter a heading for each section.' },
  'home.order': { bn: 'তালিকা বদলে গেছে। পেজটি রিফ্রেশ করে আবার সাজান।', en: 'The list has changed. Refresh the page and arrange it again.' },
  'image.invalid': { bn: 'শুধু JPG, PNG বা WebP ছবি দিন (৫ MB পর্যন্ত)।', en: 'Only a JPG, PNG or WebP picture (up to 5 MB).' },
  'offer.image': { bn: 'শুধু JPG, PNG বা WebP ছবি দিন (৫ MB পর্যন্ত)।', en: 'Only a JPG, PNG or WebP picture (up to 5 MB).' },
  'apk.required': { bn: 'APK ফাইলটি বেছে নিন।', en: 'Choose the APK file.' },
  'apk.invalid': { bn: 'এটি অ্যান্ড্রয়েড অ্যাপের APK ফাইল নয়।', en: 'This is not an Android APK file.' },
  'apk.too_large': { bn: 'APK ১৫০ MB-এর বেশি হতে পারবে না।', en: 'The APK must be 150 MB or smaller.' },
  'apk.version': { bn: 'ভার্সন যেমন 1.0.3 এভাবে দিন (৩২ অক্ষর পর্যন্ত)।', en: 'Write the version like 1.0.3 (up to 32 characters).' },
  'system.pg_dump_missing': {
    bn: 'সার্ভারে ডেটাবেসের সমান বা নতুন ভার্সনের pg_dump নেই, তাই .dump ফাইল হবে না। .sql ব্যাকআপ নিন।',
    en: "The server has no pg_dump as new as the database, so it can't make a .dump file. Take the .sql backup instead.",
  },
  'system.backup_failed': { bn: 'ব্যাকআপ তৈরি করা যায়নি। সার্ভারের লগ দেখুন।', en: "The backup couldn't be made. Check the server log." },
  'system.backup_busy': { bn: 'আরেকটি ব্যাকআপ তৈরি হচ্ছে, একটু পরে আবার চেষ্টা করুন।', en: 'Another backup is being made. Try again shortly.' },
  'vehicle.unavailable': { bn: 'এই গাড়ীটি এখন পাওয়া যাচ্ছে না।', en: 'This vehicle is not available right now.' },
  'delivery.unavailable': { bn: 'এই ডেলিভারির ধরনটি এখন নেই, আরেকটি বেছে নিন।', en: 'This delivery type is no longer offered. Choose another.' },
  'delivery.last_option': { bn: 'প্রতিটি সেবায় অন্তত একটি চালু ডেলিভারির ধরন রাখতে হবে।', en: 'Each service needs at least one delivery type that is on.' },
  'delivery.name': { bn: 'ডেলিভারির ধরনের বাংলা ও ইংরেজি নাম দিন।', en: 'Enter the delivery type’s name in Bangla and English.' },
  'referral.invalid': { bn: 'রেফার কোডটি সঠিক নয়। ঠিক করুন, অথবা ঘরটি খালি রাখুন।', en: "That referral code isn't right. Correct it, or leave the box empty." },
  'referral.own': { bn: 'নিজের কোড, বা যাকে আপনি এনেছেন তার কোড দেওয়া যাবে না।', en: "You can't use your own code, or that of a friend you brought." },
  'referral.closed': { bn: 'রেফার অফারটি এখন বন্ধ আছে।', en: 'The referral offer is off right now.' },
  'referral.already': { bn: 'কোড শুধু প্রথম অর্ডারের আগে, একবারই দেওয়া যায়।', en: 'A code can be added only once, before your first order.' },
  'referral.services': { bn: 'অন্তত একটি সেবা বেছে নিন।', en: 'Choose at least one service.' },
  'free_delivery.unavailable': { bn: 'আপনার ফ্রি ডেলিভারি আর নেই। নতুন বিল দেখে আবার অর্ডার করুন।', en: 'Your free delivery is no longer available. Check the new bill, then order again.' },
  'free_delivery.used': { bn: 'এই ফ্রি ডেলিভারি ব্যবহার হয়ে গেছে, ফেরত নেওয়া যাবে না।', en: "This free delivery has been used and can't be taken back." },
  'product.name': { bn: 'পণ্যের নাম দিন।', en: 'Enter the product’s name.' },
  'product.name_taken': { bn: 'এই নামে এই সেবায় আরেকটি পণ্য আছে।', en: 'This service already has a product with this name.' },
  'product.variety_twice': { bn: 'একই জাত দুবার দেওয়া হয়েছে।', en: 'Each variety can be listed only once.' },
  'product.price_required': { bn: 'LPG পণ্য চালু করতে হলে প্রতিটি সাইজের দাম দিন।', en: 'Give every size a price before switching an LPG product on.' },
  'product.category_missing': { bn: 'এই ক্যাটাগরিটি আর নেই। পেজটি রিফ্রেশ করে আরেকটি বেছে নিন।', en: 'That category no longer exists. Refresh the page and choose another.' },
  'hours.invalid': { bn: 'প্রতিটি সময়ের শুরু ও শেষ দিন; শেষ হবে শুরুর পরে, আর দুটি সময় একটার ওপর আরেকটা পড়বে না।', en: 'Give each window a start and a later end, without overlapping another window.' },
  'range.invalid': { bn: 'তারিখ ঠিকভাবে দিন: শেষ তারিখ শুরুর আগে হবে না, আজকের পরে হবে না, আর সময়কাল এক বছরের বেশি হবে না।', en: 'Check the dates: the end cannot be before the start or after today, and the period can be at most a year.' },
  'role.name_taken': { bn: 'এই নামে আরেকটি রোল আছে।', en: 'Another role already has this name.' },
  'role.in_use': { bn: 'এই রোলে স্টাফ আছেন। আগে তাঁদের অন্য রোল দিন।', en: 'Staff still have this role. Give them another role first.' },
  'role.locked': { bn: 'সুপার অ্যাডমিন রোল বদলানো বা মুছে ফেলা যায় না।', en: 'The Super admin role cannot be changed or deleted.' },
  'role.not_found': { bn: 'রোলটি পাওয়া যায়নি।', en: 'That role was not found.' },
  'admin.super_only': { bn: 'শুধু সুপার অ্যাডমিন এটি করতে পারেন।', en: 'Only a Super admin can do this.' },
  'role.beyond_own': { bn: 'নিজের যে অনুমতি নেই তা দেওয়া বা সরানো যাবে না।', en: 'You can only give or take away permissions you hold yourself.' },
  'role.own': { bn: 'নিজের রোল বদলানো যাবে না।', en: "You can't change your own role." },
  'admin.last_super': { bn: 'অন্তত একজন সক্রিয় সুপার অ্যাডমিন থাকতে হবে।', en: 'There must be at least one active Super admin.' },
  'admin.self': { bn: 'নিজের অ্যাকাউন্ট বন্ধ বা রোল বদল করা যাবে না।', en: 'You cannot deactivate or change the role of your own account.' },
  'field.required': { bn: 'এই ঘরটি পূরণ করুন।', en: 'This field is required.' },
  'field.invalid': { bn: 'তথ্যটি সঠিক নয়।', en: 'This value is not valid.' },
  validation: { bn: 'তথ্যগুলো ঠিকভাবে দিন।', en: 'Please check the information you entered.' },
  forbidden: { bn: 'এই কাজের অনুমতি নেই।', en: 'You are not allowed to do this.' },
  not_found: { bn: 'খুঁজে পাওয়া যায়নি।', en: 'Not found.' },
  conflict: { bn: 'তথ্যটি আগেই আছে।', en: 'This already exists.' },
  rate_limited: { bn: 'অনেকবার চেষ্টা হয়েছে, একটু পরে আবার চেষ্টা করুন।', en: 'Too many attempts. Please try again shortly.' },
  network: { bn: 'সার্ভারে সংযোগ করা যাচ্ছে না।', en: 'Cannot reach the server.' },
  server: { bn: 'কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।', en: 'Something went wrong. Please try again.' },
} as const satisfies Record<string, Text>

export type MessageCode = keyof typeof MESSAGES

export const isMessageCode = (value: unknown): value is MessageCode => typeof value === 'string' && Object.hasOwn(MESSAGES, value)

export const messageText = (code: string | undefined | null): Text => (isMessageCode(code) ? MESSAGES[code] : MESSAGES.server)

/** Body of every API error response. */
export type ApiErrorBody = {
  statusCode: number
  code: MessageCode
  message: Text
  issues?: { path: (string | number)[]; code: string }[]
}

/**
 * Picks the error to show for a form: the first code in `priority` that appears among the
 * issues, so a screen reports problems in the same order the sketches' screens did.
 */
export function pickIssueCode(issueCodes: readonly string[], priority: readonly MessageCode[]): MessageCode {
  for (const code of priority) if (issueCodes.includes(code)) return code
  return issueCodes.find(isMessageCode) ?? 'validation'
}
