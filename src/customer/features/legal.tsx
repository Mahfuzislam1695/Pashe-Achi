'use client'

import { APP_NAME, HEAD_OFFICE } from '@/shared'
import { ArrowLeft, LogIn, MapPin, MessageCircle, Phone, Trash2 } from 'lucide-react'
import Link from 'next/link'

import { DeveloperCredit } from '@/customer/components/developer-credit'
import { AppName, BrandText, ContactDock, LangToggle, Logo } from '@/customer/components/ui'
import { useLang } from '@/customer/lib/i18n'
import { webPaths as paths } from '@/customer/lib/paths'
import { useCatalog } from '@/customer/lib/queries'

/** Shown on both pages; change it with the text. */
const UPDATED = { bn: '২ জানুয়ারি ২০২৭', en: '2 January 2027' }

/**
 * The frame of the public reading pages (/privacy, /account-deletion): the landing page's header and
 * footer around a title band and plain text. Google Play and the App Store link to both. `fontClass` carries the
 * public pages' fonts (src/app/fonts.ts).
 */
function LegalPage({ title, lead, fontClass, children }: { title: React.ReactNode; lead: React.ReactNode; fontClass: string; children: React.ReactNode }) {
  const { t, lang, setLang } = useLang()
  return (
    <div className={`landing lp-legal-page ${fontClass}`}>
      <header className="lp-header">
        <div className="lp-container lp-header-row">
          <Link href={paths.entry} aria-label={APP_NAME[lang]}>
            <Logo />
          </Link>
          <div className="lp-header-actions">
            <LangToggle compact lang={lang} onChange={setLang} />
            <Link className="lp-btn lp-btn-sm lp-btn-line" href={paths.entry}>
              <ArrowLeft size={16} />
              <span className="lp-home-word">{t('হোম', 'Home')}</span>
            </Link>
          </div>
        </div>
      </header>
      <main className="lp-legal">
        <article>
          <div className="lp-legal-band">
            <div className="lp-container">
              <h1>{title}</h1>
              <p className="lp-legal-updated">{t(`সর্বশেষ আপডেট: ${UPDATED.bn}`, `Last updated: ${UPDATED.en}`)}</p>
              <p className="lp-legal-lead">{lead}</p>
            </div>
          </div>
          <div className="lp-container lp-legal-body">{children}</div>
        </article>
      </main>
      <footer className="lp-footer lp-dl-footer on-dark">
        <div className="lp-container lp-copyright">
          <span>
            © {new Date().getFullYear()} <AppName /> · <Link href={paths.privacy}>{t('প্রাইভেসি পলিসি', 'Privacy policy')}</Link> ·{' '}
            <Link href={paths.accountDeletion}>{t('অ্যাকাউন্ট মুছে ফেলা', 'Delete your account')}</Link>
          </span>
          <DeveloperCredit tone="dark" />
        </div>
      </footer>
      <ContactDock />
    </div>
  )
}

/** How to reach us: the live support line from the Catalog, and the head office. */
function ContactCard() {
  const { lang } = useLang()
  const support = useCatalog().data?.support
  return (
    <div className="lp-legal-contact">
      {support && (
        <>
          <a href={`tel:${support.phone}`}>
            <Phone size={16} />
            {support.phone}
          </a>
          <a href={support.whatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={16} />
            WhatsApp
          </a>
        </>
      )}
      <span>
        <MapPin size={16} />
        {HEAD_OFFICE.label[lang]}: {HEAD_OFFICE.address[lang]}
      </span>
    </div>
  )
}

/** /privacy: what the site and the Kingfisher app collect, why, who sees it, how long it is kept, and the customer's choices. */
export function PrivacyScreen({ fontClass = '' }: { fontClass?: string }) {
  const { t, lang } = useLang()
  const name = APP_NAME[lang]
  return (
    <LegalPage
      fontClass={fontClass}
      title={t('প্রাইভেসি পলিসি', 'Privacy policy')}
      lead={
        <BrandText
          text={t(
            `${name} কাঁচা বাজার, বাসা বদল, জরুরী ঔষুধ, পণ্য আদান প্রদান ও LPG-র সেবা দেয়: এই ওয়েবসাইটে এবং Android ও iPhone-এর ${name} অ্যাপে। আপনার কোন তথ্য আমরা রাখি, কেন রাখি আর কীভাবে আপনি তা বদলাতে বা মুছে ফেলতে পারেন, এখানে সহজ ভাষায় লেখা আছে।`,
            `${name} delivers fresh market shopping, house shifting, emergency medicine, parcels and LPG, through this website and the ${name} app for Android and iPhone. This page explains, in plain words, what we keep about you, why, and how you can change or delete it.`,
          )}
        />
      }
    >
      <section>
        <h2>{t('যে তথ্য আমরা রাখি', 'What we collect')}</h2>
        <ul>
          <li>
            <strong>{t('অ্যাকাউন্ট:', 'Account:')}</strong> {t('আপনার নাম, মোবাইল নম্বর ও ভাষা। পাসওয়ার্ড ব্যবহার করলে তা শুধু এনক্রিপ্ট করা (hash) অবস্থায় থাকে।', 'your name, mobile number and language. If you use a password, we keep only a one-way hash of it.')}
          </li>
          <li>
            <strong>{t('লোকেশন:', 'Location:')}</strong>{' '}
            {t(
              'আপনার অ্যাকাউন্ট ও প্রতিটি অর্ডারের ঠিকানা, যা আপনি নিজে লিখে দেন: ঠিকানা আর বাসা/ফ্ল্যাট/রোড। পাইকারি বাজারের অর্ডারে দোকান, প্রতিষ্ঠান বা বাসার নামও। ওয়েবসাইট আর অ্যাপের ১.০.৮ বা তার পরের ভার্সন ফোনের লোকেশন নেয় না। অ্যাপের পুরোনো ভার্সনে ম্যাপ আছে: সেখানে ম্যাপ ব্যবহার করলে ম্যাপের পিনও থাকে, আর ম্যাপ খুললে বা “বর্তমান লোকেশন” চাপলে তবেই ফোনের লোকেশন নেয়, পেছনে থেকে কখনো নয়। আগে দেওয়া পিন আপনি লোকেশন বদলালে বা অ্যাকাউন্ট মুছলে মুছে যায়; আগের অর্ডারের পিন অ্যাকাউন্ট মুছলে মুছে যায়।',
              'the address you type for your account and each order: the address and your house, flat or road. A wholesale bazar order also has the name of the shop, organisation or house. The website and app version 1.0.8 or later never read your phone’s location. Older versions of the app have a map: if you use it there, we also keep the map pin, and the app reads your phone’s location only when you open the map or tap “Current location”, never in the background. A pin you saved earlier is deleted when you change your location or delete your account; pins on past orders are deleted with your account.',
            )}
          </li>
          <li>
            <strong>{t('অর্ডার:', 'Orders:')}</strong>{' '}
            {t(
              'বাজার, ঔষুধ ও LPG-র তালিকা, আপনার দেওয়া প্রেসক্রিপশনের ছবি বা PDF, ডেলিভারির দিন ও সময়, যোগাযোগ ও গ্রহীতার মোবাইল নম্বর, নোট, বিল আর অর্ডারের প্রতিটি ধাপ।',
              'your bazar, medicine and LPG lists, the prescription photos or PDFs you upload, delivery dates and times, contact and receiver mobile numbers, notes, bills and every step of the order.',
            )}
          </li>
          <li>
            <strong>{t('নোটিফিকেশন:', 'Notifications:')}</strong>{' '}
            {t('নোটিফিকেশন চালু করলে আপনার ব্রাউজার বা ফোনের নোটিফিকেশন ঠিকানা (push token) আর ভাষা।', 'if you turn them on, the push address of your browser or phone (its push token) and your language.')}
          </li>
          <li>
            <strong>{t('রেফার:', 'Referrals:')}</strong>{' '}
            {t(
              'আপনার রেফার কোড, কে কার কোডে যোগ দিয়েছেন আর পাওয়া ফ্রি ডেলিভারি। যিনি আপনাকে এনেছেন তিনি শুধু আপনার নামের প্রথম অংশ, যোগ দেওয়ার দিন আর আপনি গোনা হয়েছেন কি না তা দেখেন; আপনি তার নামের প্রথম অংশ দেখেন। আপনার কোড যার কাছে আছে তিনিও আপনার নামের প্রথম অংশ দেখতে পান।',
              'your referral code, who joined with whose code, and the free deliveries earned. The friend who invited you sees only your first name, the day you joined and whether you count; you see their first name. Anyone who has your code can also see your first name.',
            )}
          </li>
          <li>
            <strong>{t('নিরাপত্তা:', 'Security:')}</strong>{' '}
            {t(
              'সাইন আপ, প্রোফাইল বদল ও লগইনের মতো কাজের সময় IP ঠিকানা ও ডিভাইস/ব্রাউজারের ধরন আমাদের নিরাপত্তা লগে থাকে।',
              'the IP address and the type of device or browser are written to our security log when you sign up, change your profile and so on.',
            )}
          </li>
        </ul>
        <p>
          {t(
            'আমরা আপনার কনট্যাক্ট লিস্ট, আপনার বেছে দেওয়া ছবি ছাড়া অন্য কোনো ছবি বা বিজ্ঞাপনের আইডি নিই না, এবং কোনো বিজ্ঞাপন দেখাই না।',
            'We do not read your contacts, any photos other than those you choose to upload, or advertising IDs, and we show no ads.',
          )}
        </p>
      </section>

      <section>
        <h2>{t('কেন রাখি', 'Why we use it')}</h2>
        <ul>
          <li>{t('আপনার অর্ডার নেওয়া, দাম জানানো, পৌঁছে দেওয়া এবং সমস্যায় আপনার সাথে যোগাযোগ করা।', 'To take, price and deliver your orders and to contact you about them.')}</li>
          <li>{t('দাম, অর্ডারের প্রতিটি ধাপ আর অফারের নোটিফিকেশন পাঠানো।', 'To send you prices, order updates and offers.')}</li>
          <li>{t('আপনার অ্যাকাউন্ট নিরাপদ রাখা ও প্রতারণা ঠেকানো।', 'To keep your account safe and prevent fraud.')}</li>
          <li>{t('আইন অনুযায়ী বিক্রির হিসাব রাখা।', 'To keep the sales records the law requires.')}</li>
        </ul>
      </section>

      <section>
        <h2>{t('কারা দেখতে পান', 'Who sees it')}</h2>
        <p>
          {t(
            'আমাদের স্টাফ ও ডেলিভারি কর্মী, আপনার অর্ডারের জন্য যতটুকু দরকার ততটুকু। আমরা আপনার তথ্য কখনো বিক্রি করি না। কয়েকটি সেবা আমাদের হয়ে কাজ করে:',
            'Our staff and delivery riders, as much as your order needs. We never sell your data. A few services work for us:',
          )}
        </p>
        <ul>
          <li>{t('OpenStreetMap (শুধু অ্যাপের ১.০.৮-এর আগের ভার্সনে): ম্যাপের ছবি তাদের সার্ভার থেকে আসে, আর পিনের ঠিকানা আমাদের সার্ভার তাদের Nominatim সেবা থেকে জেনে নেয় (আপনার অ্যাকাউন্টের তথ্য পাঠানো হয় না)।', 'OpenStreetMap (only app versions before 1.0.8): map pictures load from its servers, and our server asks its Nominatim service for the address of a map pin (nothing about your account is sent).')}</li>
          <li>{t('Google Firebase Cloud Messaging: অ্যাপে নোটিফিকেশন পৌঁছে দেয়।', 'Google Firebase Cloud Messaging: delivers notifications to the app.')}</li>
          <li>{t('ব্রাউজারের নোটিফিকেশন সেবা (Google, Apple, Mozilla, Microsoft): ওয়েবসাইটের নোটিফিকেশন পৌঁছে দেয়।', 'Browser push services (Google, Apple, Mozilla, Microsoft): deliver the website’s notifications.')}</li>
        </ul>
        <p>{t('Chat চাপলে WhatsApp আর আমাদের অফিসের ঠিকানা চাপলে Google Maps খোলে; সেখানে তাদের নিজেদের নীতি প্রযোজ্য।', 'Tapping Chat opens WhatsApp, and our office address opens Google Maps; their own policies apply there.')}</p>
      </section>

      <section>
        <h2>{t('কতদিন রাখি', 'How long we keep it')}</h2>
        <p>
          {t(
            'অ্যাকাউন্ট যতদিন আছে ততদিন। অ্যাকাউন্ট মুছে ফেললে নাম, মোবাইল নম্বর, লোকেশন, লগইন, নোটিফিকেশন, প্রেসক্রিপশন ফাইল ও নোটিফিকেশন ঠিকানা সাথে সাথে মুছে যায়। আগের অর্ডারগুলো বিক্রির হিসাব হিসেবে থাকে (অর্ডার নম্বর, সেবা, তালিকা, বিল ও তারিখ), কিন্তু আপনার নাম, দোকান বা প্রতিষ্ঠানের নাম, ঠিকানা, পিন ও মোবাইল নম্বর ছাড়া। প্রতারণা ঠেকাতে নিরাপত্তা লগে অ্যাকাউন্টের কাজের রেকর্ড থেকে যায়।',
            'As long as your account exists. When you delete your account, your name, mobile number, location, sign-ins, notifications, prescription files and push addresses are deleted at once. Your past orders stay as sales records (order number, service, lines, bill and dates) without your name, the shop or place name, addresses, pins or phone numbers. Our security log keeps the record of account actions, to prevent fraud.',
          )}
        </p>
      </section>

      <section>
        <h2>{t('আপনার হাতে যা আছে', 'Your choices')}</h2>
        <ul>
          <li>{t('প্রোফাইল থেকে নাম, মোবাইল নম্বর ও লোকেশন দেখুন ও বদলান।', 'See and change your name, mobile number and location in Profile.')}</li>
          <li>{t('নোটিফিকেশন যেকোনো সময় চালু বা বন্ধ করুন।', 'Turn notifications on or off at any time.')}</li>
          <li>
            {t('যেকোনো সময় অ্যাকাউন্ট মুছে ফেলুন: ', 'Delete your account at any time: ')}
            <Link href={paths.accountDeletion}>{t('কীভাবে', 'how')}</Link>
          </li>
        </ul>
      </section>

      <section>
        <h2>{t('নিরাপত্তা ও শিশু', 'Security and children')}</h2>
        <p>
          {t(
            'সব তথ্য HTTPS দিয়ে আসা-যাওয়া করে, আর পাসওয়ার্ড কখনো খোলা অবস্থায় রাখা হয় না। এই সেবা ১৩ বছরের কম বয়সীদের জন্য নয়, আর আমরা জেনেশুনে তাদের তথ্য রাখি না।',
            'Everything travels over HTTPS, and passwords are never stored in readable form. The service is not meant for children under 13, and we do not knowingly keep their data.',
          )}
        </p>
      </section>

      <section>
        <h2>{t('যোগাযোগ ও পরিবর্তন', 'Contact and changes')}</h2>
        <p>{t('এই পলিসি নিয়ে প্রশ্ন থাকলে আমাদের জানান। পলিসি বদলালে এই পাতায় নতুন তারিখসহ জানানো হবে।', 'Ask us anything about this policy. If it changes, this page will show the new version and its date.')}</p>
        <ContactCard />
      </section>
    </LegalPage>
  )
}

/**
 * /account-deletion: the "web link" Google Play asks for. How to delete the account in the app, on
 * the website or through support, and what is deleted and kept. `signedIn` comes from the session cookie.
 */
export function AccountDeletionScreen({ signedIn, fontClass = '' }: { signedIn: boolean; fontClass?: string }) {
  const { t, lang } = useLang()
  const name = APP_NAME[lang]
  return (
    <LegalPage
      fontClass={fontClass}
      title={<BrandText text={t(`${name} অ্যাকাউন্ট মুছে ফেলুন`, `Delete your ${name} account`)} />}
      lead={t(
          'অ্যাপ বা ওয়েবসাইট থেকে নিজেই যেকোনো সময় অ্যাকাউন্ট মুছে ফেলতে পারেন। চলমান অর্ডার থাকলে আগে তা শেষ হতে দিন বা বাতিল করুন।',
          'You can delete your account yourself at any time, in the app or on the website. If an order is still running, let it finish or cancel it first.',
      )}
    >
      <section>
        <h2>{t('কীভাবে মুছবেন', 'How to delete it')}</h2>
        <ol>
          <li>
            <BrandText text={t(`${name} অ্যাপে: প্রোফাইল → অ্যাকাউন্ট মুছে ফেলুন → আপনার মোবাইল নম্বর লিখে নিশ্চিত করুন।`, `In the ${name} app: Profile → Delete account → type your mobile number to confirm.`)} />
          </li>
          <li>{t('ওয়েবসাইটে: লগইন করুন → প্রোফাইল → অ্যাকাউন্ট মুছে ফেলুন।', 'On the website: log in → Profile → Delete account.')}</li>
          <li>
            {t(
              'লগইন করতে না পারলে অ্যাকাউন্টের মোবাইল নম্বর থেকে আমাদের কল বা WhatsApp করুন; ৭ দিনের মধ্যে আমরা মুছে দেব।',
              'If you can’t log in, call or WhatsApp us from the account’s mobile number and we will delete it within 7 days.',
            )}
          </li>
        </ol>
        <div className="lp-legal-actions">
          <Link className="primary-button" href={signedIn ? `${paths.profile}#delete-account` : `${paths.login}?next=${encodeURIComponent(paths.profile)}`}>
            {signedIn ? <Trash2 size={17} /> : <LogIn size={17} />}
            {signedIn ? t('প্রোফাইলে যান', 'Go to Profile') : t('লগইন করে মুছুন', 'Log in to delete')}
          </Link>
        </div>
      </section>

      <section>
        <h2>{t('যা মুছে যায়', 'What is deleted')}</h2>
        <ul>
          <li>{t('আপনার নাম, মোবাইল নম্বর, লোকেশন ও পয়েন্ট।', 'Your name, mobile number, location and points.')}</li>
          <li>{t('সব ডিভাইসের লগইন: সব জায়গা থেকে সাথে সাথে লগআউট হয়ে যাবেন।', 'Your sign-ins on every device: you are signed out everywhere at once.')}</li>
          <li>{t('নোটিফিকেশন, ফোন ও ব্রাউজারের নোটিফিকেশন ঠিকানা আর প্রেসক্রিপশনের ফাইল।', 'Your notifications, the push addresses of your phones and browsers, and your prescription files.')}</li>
          <li>{t('অব্যবহৃত ফ্রি ডেলিভারি, আর যেসব রেফার এখনো গোনা হয়নি।', 'Free deliveries you have not used, and referrals that do not count yet.')}</li>
          <li>{t('আগের অর্ডারের দোকান বা প্রতিষ্ঠানের নাম, ঠিকানা, ম্যাপের পিন, মোবাইল নম্বর ও নোট।', 'The shop or place names, addresses, map pins, phone numbers and notes on your past orders.')}</li>
        </ul>
      </section>

      <section>
        <h2>{t('যা থেকে যায়', 'What is kept')}</h2>
        <ul>
          <li>{t('আগের অর্ডারগুলো বিক্রির হিসাব হিসেবে: অর্ডার নম্বর, সেবা, তালিকা, বিল ও তারিখ, কিন্তু আপনার পরিচয় ছাড়া।', 'Your past orders as sales records: order number, service, lines, bill and dates, without anything that identifies you.')}</li>
          <li>{t('আগে গোনা হওয়া রেফার, আপনার নাম ছাড়া, যাতে আপনার বন্ধুর পুরস্কার ঠিক থাকে।', 'Referrals that already counted, without your name, so your friend keeps their reward.')}</li>
          <li>{t('প্রতারণা ঠেকাতে নিরাপত্তা লগে অ্যাকাউন্টের কাজের রেকর্ড।', 'The record of account actions in our security log, to prevent fraud.')}</li>
        </ul>
        <p>{t('মুছে ফেলা আর ফেরানো যায় না। একই নম্বর দিয়ে পরে আবার নতুন অ্যাকাউন্ট খুলতে পারবেন।', 'Deletion can’t be undone. You can open a new account with the same number later.')}</p>
      </section>

      <section>
        <h2>{t('যোগাযোগ', 'Contact')}</h2>
        <ContactCard />
      </section>
    </LegalPage>
  )
}
