'use client'

import { type Pricing, scene, type SceneName, SERVICE_IDS, SERVICE_LABELS, serviceArt, type ServiceId } from '@/shared'
import { ArrowRight, BadgePercent, ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { SERVICE_ICONS } from '@/customer/features/orders'
import { useLang } from '@/customer/lib/i18n'
import { usePaths } from '@/customer/lib/paths'
import { useCatalog, useOffers } from '@/customer/lib/queries'

/**
 * A painted scene (SCENES in brand.ts). `phone` is another scene for windows narrower than `phoneBelow`.
 * `alt` stays empty when the words beside it already say what it shows.
 */
export function Scene({ name, sizes, phone, phoneBelow = 640, alt = '', priority = false, className }: { name: SceneName; sizes: string; phone?: SceneName; phoneBelow?: number; alt?: string; priority?: boolean; className?: string }) {
  const { avif, webp, src, width, height } = scene(name)
  const small = phone && scene(phone)
  const media = `(max-width: ${phoneBelow - 0.02}px)`
  return (
    <picture className={className}>
      {small && <source media={media} type="image/avif" srcSet={small.avif} sizes="100vw" width={small.width} height={small.height} />}
      {small && <source media={media} type="image/webp" srcSet={small.webp} sizes="100vw" width={small.width} height={small.height} />}
      <source type="image/avif" srcSet={avif} sizes={sizes} />
      <source type="image/webp" srcSet={webp} sizes={sizes} />
      <img src={src} alt={alt} width={width} height={height} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" />
    </picture>
  )
}

/** A service's painted object, transparent, for a light plate. The service's name always stands beside it. */
export function ServiceArt({ service, sizes, priority = false, className = '' }: { service: ServiceId; sizes: string; priority?: boolean; className?: string }) {
  return <img className={`service-art ${className}`.trim()} {...serviceArt(service)} sizes={sizes} alt="" loading={priority ? 'eager' : 'lazy'} decoding="async" />
}

/** One line about each service: the landing page cards, the service banners and the home slider. */
export function useServiceBlurbs(): Record<ServiceId, string> {
  const { t } = useLang()
  return {
    bazar: t('বাজারের লিস্ট লিখে দিন, আমরা বাজার করে বাসায় পৌঁছে দেব।', 'Write your list; we do the shopping and bring it home.'),
    shifting: t('গাড়ী, লেবার আর ফ্লোর বেছে নিন; দূরত্ব দেখে গাড়ী ভাড়া জানিয়ে দেব।', 'Pick a vehicle, labourers and floors; we price the vehicle by distance.'),
    medicine: t('প্রেসক্রিপশন আপলোড করুন, ঔষুধ পৌঁছে যাবে আপনার ঠিকানায়।', 'Upload your prescription and we deliver the medicine.'),
    parcel: t('পণ্য এক ঠিকানা থেকে নিয়ে আরেক ঠিকানায় পৌঁছে দিই।', 'We collect a parcel from one address and deliver it to another.'),
    lpg: t('গ্যাস রিফিল, নতুন সিলিন্ডার, রেগুলেটর ও পাইপ, নির্দিষ্ট দামে বাসায় পৌঁছে দিই।', 'Gas refills, new cylinders, regulators and pipes at fixed prices, brought to your home.'),
  }
}

/** Each service's main charge from the live catalog, or null until it loads. */
export function useServiceCharges(pricing: Pricing | undefined): Record<ServiceId, string> | null {
  const { t, taka } = useLang()
  if (!pricing) return null
  return {
    bazar: `${t('ডেলিভারি', 'Delivery')} ${taka(pricing.bazarDeliveryFee)}`,
    shifting: `${t('লেবার', 'Labour')} ${taka(pricing.wagePerLabourer)}${t('/জন', ' each')}`,
    medicine: `${t('ডেলিভারি', 'Delivery')} ${taka(pricing.medicineDeliveryFee)}`,
    parcel: `${t('ডেলিভারি', 'Delivery')} ${taka(pricing.parcelDeliveryFee)}`,
    lpg: `${t('ডেলিভারি', 'Delivery')} ${taka(pricing.lpgDeliveryFee)}`,
  }
}

/** "কাঁচা বাজার অর্ডার করুন" / "Order fresh market": a link to a service's form (LPG keeps its capitals). */
export function useOrderLabel(): (service: ServiceId) => string {
  const { t } = useLang()
  return service => {
    const { bn, en } = SERVICE_LABELS[service]
    return t(`${bn} অর্ডার করুন`, `Order ${service === 'lpg' ? en : en.toLowerCase()}`)
  }
}

/** The banner at the top of a service form: the service's painted object, name, what it does and its charge. */
export function ServiceBanner({ id }: { id: ServiceId }) {
  const { text } = useLang()
  const blurbs = useServiceBlurbs()
  const charges = useServiceCharges(useCatalog().data?.pricing)
  const Icon = SERVICE_ICONS[id]
  return (
    <figure className={`photo-banner svc-${id}`}>
      <ServiceArt service={id} sizes="(min-width: 1024px) 200px, 120px" priority />
      <figcaption className="photo-banner-copy">
        <span className="photo-banner-icon" aria-hidden="true">
          <Icon size={20} />
        </span>
        <strong>{text(SERVICE_LABELS[id])}</strong>
        <span className="photo-banner-sub">{blurbs[id]}</span>
        {charges && <span className="photo-banner-chip">{charges[id]}</span>}
      </figcaption>
    </figure>
  )
}

export type Slide = {
  key: string
  offer: boolean
  tone: string
  /** Null shows the slide's colour alone. */
  image: { src: string; srcSet?: string } | null
  /** This service's painted object on its plate, in place of an image. */
  art?: ServiceId
  eyebrow?: string
  title: string
  subtitle: string
  href?: string
  cta?: string
}

const SLIDE_INTERVAL_MS = 5000

/** The banner on the bazar form: running offers first, then the services. */
export function PromoSlider({ current }: { current: ServiceId }) {
  const { t, text } = useLang()
  const paths = usePaths()
  const blurbs = useServiceBlurbs()
  const charges = useServiceCharges(useCatalog().data?.pricing)
  const offers = useOffers().data ?? []

  const slides: Slide[] = [
    ...offers.map(offer => ({
      key: `offer-${offer.id}`,
      offer: true,
      tone: offer.service ? `svc-${offer.service}` : 'tone-orange',
      image: offer.imageUrl ? { src: offer.imageUrl } : offer.service ? null : { src: scene('handover').src, srcSet: scene('handover').webp },
      art: offer.imageUrl ? undefined : (offer.service ?? undefined),
      eyebrow: t('আজকের অফার', "Today's offer"),
      title: text(offer.title),
      subtitle: offer.body ? text(offer.body) : '',
      href: paths.offers,
      cta: t('অফার দেখুন', 'See the offer'),
    })),
    ...SERVICE_IDS.map(service => ({
      key: service,
      offer: false,
      tone: `svc-${service}`,
      image: null,
      art: service,
      eyebrow: charges?.[service] ?? t('আমাদের সেবা', 'Our service'),
      title: text(SERVICE_LABELS[service]),
      subtitle: blurbs[service],
      // The slide of the open screen points at the form below it instead of a link.
      href: service === current ? undefined : paths.service(service),
      cta: service === current ? undefined : t('অর্ডার করুন', 'Order now'),
    })),
  ]
  return <Carousel slides={slides} label={t('অফার ও সেবা', 'Offers and services')} />
}

/**
 * Slides with a photo, words and an optional button. Swipe or use the arrows and dots; it moves on by
 * itself every few seconds, except while the pointer or focus is on it, the tab is hidden, or the
 * visitor asked for reduced motion. One slide shows no controls.
 */
export function Carousel({ slides, label, className = '' }: { slides: Slide[]; label: string; className?: string }) {
  const { t, digits } = useLang()
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = slides.length

  const goTo = (index: number) => {
    const element = track.current
    if (!element) return
    const next = (index + count) % count
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollTo({ left: next * element.clientWidth, behavior: reduced ? 'auto' : 'smooth' })
  }

  // A hidden tab stops the slider; coming back starts it again.
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  // Each slide that comes into view starts a fresh wait before the next one.
  useEffect(() => {
    if (paused || !visible || count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setTimeout(() => goTo(active + 1), SLIDE_INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [active, paused, visible, count])

  return (
    <section
      className={`promo-slider ${className}`}
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false)
      }}
    >
      <div
        ref={track}
        className="promo-track"
        onScroll={event => {
          const element = event.currentTarget
          setActive(Math.round(element.scrollLeft / Math.max(1, element.clientWidth)))
        }}
      >
        {slides.map((slide, index) => (
          <div
            key={slide.key}
            className={`promo-slide ${slide.tone} ${slide.offer ? 'is-offer' : ''} ${slide.art ? 'has-art' : ''}`}
            role="group"
            aria-roledescription="slide"
            aria-label={`${digits(index + 1)} / ${digits(count)}`}
          >
            {slide.art && <ServiceArt service={slide.art} sizes="(min-width: 1024px) 230px, 130px" priority={!index} />}
            {slide.image && <img src={slide.image.src} srcSet={slide.image.srcSet} sizes="(min-width: 1024px) 1100px, 100vw" alt="" loading={index ? 'lazy' : 'eager'} decoding="async" />}
            <div className="promo-copy">
              {slide.eyebrow && (
                <span className="promo-eyebrow">
                  {slide.offer && <BadgePercent size={13} />}
                  {slide.eyebrow}
                </span>
              )}
              <strong>{slide.title}</strong>
              {slide.subtitle && <span className="promo-sub">{slide.subtitle}</span>}
              {slide.href && slide.cta && (
                <Link className="promo-cta" href={slide.href} tabIndex={index === active ? 0 : -1}>
                  {slide.cta}
                  <ArrowRight size={15} />
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
      {count > 1 && (
        <div className="promo-controls">
          <button type="button" className="promo-arrow" aria-label={t('আগের স্লাইড', 'Previous slide')} onClick={() => goTo(active - 1)}>
            <ChevronLeft size={18} />
          </button>
          <div className="promo-dots">
            {slides.map((slide, index) => (
              <button
                key={slide.key}
                type="button"
                className={index === active ? 'active' : ''}
                aria-label={t(`স্লাইড ${digits(index + 1)}`, `Slide ${index + 1}`)}
                aria-current={index === active ? 'true' : undefined}
                onClick={() => goTo(index)}
              />
            ))}
          </div>
          <button type="button" className="promo-arrow" aria-label={t('পরের স্লাইড', 'Next slide')} onClick={() => goTo(active + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </section>
  )
}
