'use client'

import { SERVICE_IDS, SERVICE_LABELS, SERVICE_NAV_LABELS, type ServiceId } from '@/shared'
import { useQueryClient } from '@tanstack/react-query'
import { BadgePercent, Bell, ChevronRight, ClipboardList, Gift, House, LogOut, Menu, RotateCw, UserRound, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { SERVICE_ICONS } from '@/customer/features/orders'
import { api } from '@/customer/lib/api'
import { DraftsProvider } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { usePaths } from '@/customer/lib/paths'
import { forgetCustomerPush, PushProvider } from '@/customer/lib/push'
import { useCatalog, useMe, useOffers, useReferral, useUnreadCount } from '@/customer/lib/queries'
import { RealtimeProvider } from '@/customer/lib/realtime'
import { BazarTypeProvider, useBazarType } from './bazar-type'
import { DeveloperCredit } from './developer-credit'
import { ContactDock, FormError, LangToggle, Logo } from './ui'

/**
 * The signed-in frame: drawer, top bar (language, bell, avatar), page body and the bottom nav
 * (Home and the services, as the owner asked; orders, offers and profile are in the drawer, and
 * the bell and avatar in the top bar). Renders nothing but a splash until the customer and the catalog are loaded,
 * so every screen below can rely on useSession().
 *
 * The phone layout below 1024px and the desktop layout from 1024px (the `.mode-web` rules in globals.css).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const me = useMe()
  const catalog = useCatalog()
  const { t } = useLang()

  if (me.isSuccess && catalog.isSuccess) {
    return (
      <DraftsProvider>
        <RealtimeProvider>
          <PushProvider>
            <BazarTypeProvider>
              <Frame>{children}</Frame>
            </BazarTypeProvider>
          </PushProvider>
        </RealtimeProvider>
      </DraftsProvider>
    )
  }

  const failed = (me.isError && me.error) || (catalog.isError && catalog.error)
  return (
    <main className="app-shell splash mode-web">
      <Logo />
      {failed && (
        <div className="confirm splash-error">
          <FormError code="network" />
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              void me.refetch()
              void catalog.refetch()
            }}
          >
            <RotateCw size={16} />
            {t('আবার চেষ্টা করুন', 'Try again')}
          </button>
        </div>
      )}
    </main>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  const { t, text, lang, setLang, digits } = useLang()
  const router = useRouter()
  const paths = usePaths()
  const pathname = usePathname()
  const queryClient = useQueryClient()
  const user = useMe().data!
  const unread = useUnreadCount().data?.count ?? 0
  const offerCount = useOffers().data?.length ?? 0
  const referral = useReferral().data
  const freeDeliveries = referral?.freeDeliveries.available ?? 0
  // With the program off, the menu keeps it only for someone who still has a free delivery.
  const showRefer = !!referral && (referral.program.enabled || freeDeliveries > 0)
  const [menuOpen, setMenuOpen] = useState(false)
  const { ask } = useBazarType()

  // Home and the service tabs switch instantly: their routes are prefetched once.
  useEffect(() => {
    router.prefetch(paths.home)
    for (const service of SERVICE_IDS) router.prefetch(paths.service(service))
  }, [router, paths])

  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`)
  // The web layout's top bar names the open screen (on a phone the logo sits there instead).
  const activeService = SERVICE_IDS.find(service => isActive(paths.service(service)))
  const title = activeService
    ? text(SERVICE_LABELS[activeService])
    : isActive(paths.home)
      ? t('হোম', 'Home')
      : isActive(paths.orders)
        ? t('অর্ডার হিস্ট্রি', 'Order history')
        : isActive(paths.notifications)
          ? t('নোটিফিকেশন', 'Notifications')
          : isActive(paths.offers)
            ? t('আজকের অফার', "Today's offers")
            : isActive(paths.refer)
              ? t('রেফার করুন', 'Refer & share')
              : t('প্রোফাইল', 'Profile')
  const go = (path: string) => {
    setMenuOpen(false)
    router.push(path)
    window.scrollTo({ top: 0 })
  }
  // কাঁচা বাজার asks পাইকারি or খুচরা first (owner's request); the answer opens the form.
  const openService = (service: ServiceId) => {
    if (service !== 'bazar') return go(paths.service(service))
    setMenuOpen(false)
    ask()
  }
  const popup = (service: ServiceId) => (service === 'bazar' ? ('dialog' as const) : undefined)
  // The phone's bottom nav: হোম · কাঁচা বাজার · বাসা-বদল · মেডিসিন · পার্সেল · LPG (owner's markup).
  const tabs = [
    { path: paths.home, icon: House, tone: 'tone-indigo', label: t('হোম', 'Home'), open: () => go(paths.home), popup: undefined },
    ...SERVICE_IDS.map(service => ({
      path: paths.service(service),
      icon: SERVICE_ICONS[service],
      tone: `svc-${service}`,
      label: text(SERVICE_NAV_LABELS[service]),
      open: () => openService(service),
      popup: popup(service),
    })),
  ]
  const signOut = async () => {
    setMenuOpen(false)
    await forgetCustomerPush()
    await api.auth.logout().catch(() => undefined)
    queryClient.clear()
    router.replace(paths.entry)
  }

  return (
    <main className="app-shell mode-web">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          <Logo />
          <button className="icon-button close-menu" aria-label={t('মেনু বন্ধ করুন', 'Close menu')} onClick={() => setMenuOpen(false)}>
            <X size={20} />
          </button>
        </div>
        <button type="button" className="workspace" onClick={() => go(paths.profile)}>
          <div className="avatar">{user.name[0]}</div>
          <div>
            <strong>{user.name}</strong>
            <span>
              {user.mobile} · {t('point', 'Points')} {user.points}
            </span>
          </div>
          <ChevronRight size={16} />
        </button>
        <nav className="side-nav" aria-label={t('প্রধান মেনু', 'Main navigation')}>
          <button className={`nav-item tone-indigo ${isActive(paths.home) ? 'active' : ''}`} onClick={() => go(paths.home)}>
            <i className="menu-tile">
              <House size={18} />
            </i>
            <span>{t('হোম', 'Home')}</span>
          </button>
          <p className="nav-label">{t('সেবাসমূহ', 'SERVICES')}</p>
          {SERVICE_IDS.map(service => {
            const Icon = SERVICE_ICONS[service]
            return (
              <button key={service} className={`nav-item svc-${service} ${isActive(paths.service(service)) ? 'active' : ''}`} aria-haspopup={popup(service)} onClick={() => openService(service)}>
                <i className="menu-tile">
                  <Icon size={18} />
                </i>
                <span>{text(SERVICE_LABELS[service])}</span>
              </button>
            )
          })}
          <button className={`nav-item offers-nav tone-coral ${isActive(paths.offers) ? 'active' : ''}`} onClick={() => go(paths.offers)}>
            <i className="menu-tile">
              <BadgePercent size={18} />
            </i>
            <span>{t('আজকের অফার', "Today's offers")}</span>
            {offerCount > 0 && <span className="nav-count">{digits(offerCount)}</span>}
          </button>
          {showRefer && (
            <button className={`nav-item tone-violet ${isActive(paths.refer) ? 'active' : ''}`} onClick={() => go(paths.refer)}>
              <i className="menu-tile">
                <Gift size={18} />
              </i>
              <span>{t('রেফার করুন', 'Refer & share')}</span>
              {freeDeliveries > 0 && (
                <span className="nav-count" aria-label={t(`${digits(freeDeliveries)}টি ফ্রি ডেলিভারি আছে`, `${freeDeliveries} free deliveries ready`)}>
                  {digits(freeDeliveries)}
                </span>
              )}
            </button>
          )}
          <p className="nav-label account-label">{t('অ্যাকাউন্ট', 'ACCOUNT')}</p>
          <button className={`nav-item tone-blue ${isActive(paths.orders) ? 'active' : ''}`} onClick={() => go(paths.orders)}>
            <i className="menu-tile">
              <ClipboardList size={18} />
            </i>
            <span>{t('অর্ডার হিস্ট্রি', 'Order history')}</span>
          </button>
          <button className={`nav-item tone-sun ${isActive(paths.notifications) ? 'active' : ''}`} onClick={() => go(paths.notifications)}>
            <i className="menu-tile">
              <Bell size={18} />
            </i>
            <span>{t('নোটিফিকেশন', 'Notifications')}</span>
          </button>
          <button className={`nav-item tone-indigo ${isActive(paths.profile) ? 'active' : ''}`} onClick={() => go(paths.profile)}>
            <i className="menu-tile">
              <UserRound size={18} />
            </i>
            <span>{t('প্রোফাইল', 'Profile')}</span>
          </button>
        </nav>
        <button className="logout nav-item tone-danger" onClick={() => void signOut()}>
          <i className="menu-tile">
            <LogOut size={18} />
          </i>
          <span>{t('সাইন আউট', 'Sign out')}</span>
        </button>
        <DeveloperCredit compact />
      </aside>
      {menuOpen && <button className="scrim" aria-label={t('মেনু বন্ধ করুন', 'Close menu')} onClick={() => setMenuOpen(false)} />}
      <section className="content">
        <header className="topbar">
          <button className="icon-button menu-trigger" aria-label={t('মেনু খুলুন', 'Open menu')} onClick={() => setMenuOpen(true)}>
            <Menu size={22} />
          </button>
          <div className="mobile-logo">
            <Logo />
          </div>
          <h1 className="topbar-title">{title}</h1>
          <div className="topbar-right">
            <LangToggle compact lang={lang} onChange={setLang} />
            <button
              type="button"
              className="icon-button bell-button"
              aria-label={unread ? t(`নোটিফিকেশন, ${digits(unread)}টি নতুন`, `Notifications, ${unread} new`) : t('নোটিফিকেশন', 'Notifications')}
              onClick={() => go(paths.notifications)}
            >
              <Bell size={20} />
              {unread > 0 && <span className="bell-badge">{unread > 99 ? '99+' : digits(unread)}</span>}
            </button>
            <button type="button" className="top-avatar" aria-label={t('প্রোফাইল', 'Profile')} onClick={() => go(paths.profile)}>
              {user.name[0]}
            </button>
          </div>
        </header>
        <div className="page-body">{children}</div>
        <ContactDock raised />
        <nav className="bottom-nav" aria-label={t('প্রধান মেনু', 'Main navigation')}>
          {tabs.map(tab => {
            const active = isActive(tab.path)
            return (
              <button key={tab.path} className={`${tab.tone} ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} aria-haspopup={tab.popup} onClick={tab.open}>
                <i className="menu-tile">
                  <tab.icon size={20} />
                </i>
                <span>{tab.label}</span>
              </button>
            )
          })}
        </nav>
      </section>
    </main>
  )
}
