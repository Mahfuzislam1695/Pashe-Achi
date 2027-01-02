'use client'

import { APP_DOWNLOADS, APP_NAME } from '@/shared'
import { ArrowLeft, FileDown, Play, Smartphone } from 'lucide-react'
import Link from 'next/link'

import { ServiceArt } from '@/customer/components/banner'
import { DeveloperCredit } from '@/customer/components/developer-credit'
import { AppName, ContactDock, LangToggle, Logo } from '@/customer/components/ui'
import { useLang } from '@/customer/lib/i18n'
import { webPaths as paths } from '@/customer/lib/paths'

/**
 * /app-download: the Kingfisher app (mobile/) on Google Play and as an APK, each "শীঘ্রই আসছে" until
 * its link is set in APP_DOWNLOADS (src/shared/brand.ts), and the website, which works in any phone's
 * browser. What can be had now comes first, the best of it as the large card. It has the landing page's look and its Chat/Call dock (at every width here); `fontClass`
 * carries the landing page's headline font.
 */
export function DownloadScreen({ fontClass = '' }: { fontClass?: string }) {
  const { t, lang, setLang } = useLang()
  const { playStore, apk } = APP_DOWNLOADS
  const soon = <span className="lp-soon">{t('শীঘ্রই আসছে', 'Coming soon')}</span>

  const options: { id: string; live: boolean; body: (button: string) => React.ReactNode }[] = [
    {
      id: 'play',
      live: playStore !== null,
      body: button => (
        <>
          <Play size={24} />
          <strong>
            Google Play
            {!playStore && soon}
          </strong>
          <p>{t('Play Store থেকে ইনস্টল করুন, আপডেট আপনাআপনি আসবে।', 'Install it from the Play Store; updates arrive on their own.')}</p>
          {playStore && (
            <a className={button} href={playStore} target="_blank" rel="noopener noreferrer">
              <Play size={18} />
              {t('Google Play-তে দেখুন', 'Open in Google Play')}
            </a>
          )}
        </>
      ),
    },
    {
      id: 'apk',
      live: apk !== null,
      body: button => (
        <>
          <FileDown size={24} />
          <strong>
            {t('Android অ্যাপ (APK)', 'Android app (APK)')}
            {!apk && soon}
          </strong>
          <p>{t('Play Store ছাড়াই সরাসরি ফোনে ইনস্টল করুন।', 'Install it straight on your phone, without the Play Store.')}</p>
          {apk && (
            <>
              <a className={button} href={apk} download>
                <FileDown size={18} />
                {t('APK ডাউনলোড করুন', 'Download the APK')}
              </a>
              <p className="lp-dl-note">{t('ইনস্টলের সময় ফোন এই উৎস থেকে ইনস্টলের অনুমতি চাইতে পারে; অনুমতি দিন।', 'Your phone may ask you to allow installs from this source; allow it to install.')}</p>
            </>
          )}
        </>
      ),
    },
    {
      id: 'web',
      live: true,
      body: button => (
        <>
          <Smartphone size={24} />
          <strong>
            {t('ওয়েবসাইট', 'The website')}
            <span className="lp-ready">{t('এখনই চালু', 'Available now')}</span>
          </strong>
          <p>
            {t(
              'কিছু ডাউনলোড করতে হয় না: iPhone সহ যেকোনো ফোনের ব্রাউজারে একই সব সেবা পাবেন।',
              'Nothing to download: every service works in any phone’s browser, iPhone included.',
            )}
          </p>
          <Link className={button} href={paths.home}>
            <Smartphone size={18} />
            {t('ওয়েবসাইটে অর্ডার করুন', 'Order on the website')}
          </Link>
        </>
      ),
    },
  ]
  // The website is always live, so there is always a first one.
  const [main, ...rest] = options.toSorted((a, b) => Number(b.live) - Number(a.live))

  return (
    <div className={`landing lp-dl-page ${fontClass}`}>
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

      <main className="lp-dl">
        <div className="lp-container lp-dl-grid">
          <div className="lp-dl-copy">
            <p className="lp-tagline">
              <AppName />
            </p>
            <h1>{t('অ্যাপ ডাউনলোড করুন', 'Get the app')}</h1>
            <p className="lp-dl-lead">
              {t(
                'ফোন থেকেই বাজার, ঔষুধ, LPG, পার্সেল আর বাসা বদলের অর্ডার দিন। দাম এলে আর অর্ডারের প্রতিটি ধাপে নোটিফিকেশন পাবেন।',
                'Order groceries, medicine, LPG, parcels and house moves from your phone, with a notification when the price arrives and at every step.',
              )}
            </p>
          </div>

          <div className="lp-dl-option lp-dl-main">{main.body('lp-btn lp-btn-go')}</div>

          <div className="lp-dl-scene">
            <div className="lp-phone">
              <img src={`/images/app-${lang}.webp`} alt={t('অ্যাপের কাঁচা বাজার স্ক্রিন', 'The fresh market screen of the app')} width={780} height={1688} />
            </div>
            <ServiceArt service="bazar" className="svc-bazar" sizes="200px" />
            <ServiceArt service="lpg" className="svc-lpg" sizes="120px" />
            <ServiceArt service="parcel" className="svc-parcel" sizes="170px" />
          </div>

          <ul className="lp-dl-options">
            {rest.map(option => (
              <li key={option.id} className="lp-dl-option">
                {option.body('lp-btn lp-btn-line')}
              </li>
            ))}
          </ul>
        </div>
      </main>

      <footer className="lp-footer lp-dl-footer on-dark">
        <div className="lp-container lp-copyright">
          <span>
            © {new Date().getFullYear()} <AppName /> · <Link href={paths.privacy}>{t('প্রাইভেসি পলিসি', 'Privacy policy')}</Link>
          </span>
          <DeveloperCredit tone="dark" />
        </div>
      </footer>
      <ContactDock />
    </div>
  )
}
