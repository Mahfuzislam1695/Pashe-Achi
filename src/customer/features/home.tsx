'use client'

import { type HomeBannerDto, type HomeBannerTarget, type HomeCategoryDto, SERVICE_IDS, SERVICE_KEYWORDS, SERVICE_LABELS, shortArea, type Text, unpriced, withBazarType } from '@/shared'
import { ChevronDown, ChevronRight, MapPin, PencilLine, Plus, Search } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

import { Carousel, type Slide, useServiceCharges } from '@/customer/components/banner'
import { useBazarType, useBazarTypeOptions } from '@/customer/components/bazar-type'
import { LocationSheet, locationInput } from '@/customer/components/location-sheet'
import { DEBOUNCE_MS, productDetails, ProductThumb, useDebounced, varietiesOf, varietyLabel, varietyPrice } from '@/customer/components/product-suggest'
import { type BazarItem, productItem, useAddToBazar } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { usePaths } from '@/customer/lib/paths'
import { useHomeContent, useOffers, useProductSuggestions, useSaveMyLocation, useSession } from '@/customer/lib/queries'
import { OfferCard } from './offers'
import { SERVICE_ICONS } from './orders'

/**
 * Home, where a signed-in customer lands: their location, a search that writes the bazar list, then
 * what staff set on /admin/home: the banners, the bazar's categories, the service pictures and each
 * section's heading and visibility. আজকের অফার comes from the Offers page. The bazar has two sections
 * (owner's markup): "কাঁচা বাজার - পাইকারি", with only the categories that have something sold so, and
 * "কাঁচা বাজার - খুচরা", with all of them; a tap opens that list. A category with products opens its page (features/category.tsx: মাছ → রুই, ইলিশ …);
 * one without, and the searches, become bazar list rows. There is no cart and no price: staff price the
 * list as usual. If the content can't load, the location, the search and the services still work.
 */
export function HomeScreen() {
  const { text } = useLang()
  const paths = usePaths()
  const router = useRouter()
  const addToBazar = useAddToBazar()
  const home = useHomeContent().data
  const offers = useOffers().data ?? []
  const categories = home?.categories ?? []
  const { wholesale, chosen, choose } = useBazarType()
  /** The list in use; null before the customer chooses one (the form then asks). */
  const kind = chosen ? wholesale : null

  const openBazar = (item?: string | BazarItem, list = kind) => {
    if (item) addToBazar(item, list)
    router.push(paths.service('bazar'))
  }
  // A category with products opens its page; otherwise the form, with a row named after it unless it is আরও.
  const openCategory = (category: HomeCategoryDto, list = kind) =>
    (list ? category.wholesaleCount : category.productCount) > 0 ? router.push(paths.category(category.id)) : openBazar(category.addsItem ? text(category.name) : undefined, list)

  return (
    <div className="home-screen">
      <LocationRow />
      <HomeSearch categories={categories} onAdd={item => openBazar(item)} onCategory={category => openCategory(category)} />

      {!!home?.banners.length && <HomeBanners banners={home.banners} />}

      {!!categories.length && home?.sections.categories.visible && (
        <BazarSections
          heading={home.sections.categories.heading}
          categories={categories}
          onCategory={(category, list) => {
            choose(list)
            openCategory(category, list)
          }}
          onWrite={list => {
            choose(list)
            openBazar(undefined, list)
          }}
        />
      )}

      {home?.sections.services.visible !== false && <HomeServices heading={home?.sections.services.heading} images={home?.serviceImages} />}

      {offers.length > 0 && home?.sections.offers.visible && <HomeOffers heading={home.sections.offers.heading} />}
    </div>
  )
}

/**
 * The bazar's categories, once to buy পাইকারি and once খুচরা (owner's markup). খুচরা has every tile;
 * পাইকারি only those with something sold so, since few goods are, and always the way to write the list
 * oneself (the only thing there until staff choose what is sold পাইকারি).
 */
function BazarSections({ heading, categories, onCategory, onWrite }: { heading: Text; categories: HomeCategoryDto[]; onCategory: (category: HomeCategoryDto, wholesale: boolean) => void; onWrite: (wholesale: boolean) => void }) {
  const { t, text } = useLang()
  return useBazarTypeOptions().map(({ wholesale, icon: Icon, hint }) => {
    const id = wholesale ? 'home-wholesale' : 'home-retail'
    const tiles = wholesale ? categories.filter(category => category.wholesaleCount > 0) : categories
    return (
      <section key={id} className="home-section home-bazar svc-bazar" aria-labelledby={id} aria-describedby={`${id}-hint`}>
        <div className="home-bazar-head">
          <i className="menu-tile">
            <Icon size={20} aria-hidden="true" />
          </i>
          <div>
            <h2 id={id}>{text(withBazarType(heading, wholesale))}</h2>
            <p id={`${id}-hint`}>{hint}</p>
          </div>
        </div>
        {tiles.length > 0 && (
          <div className="home-categories">
            {tiles.map(category => (
              <button key={category.id} type="button" className={`home-category tone-${category.tone}`} onClick={() => onCategory(category, wholesale)}>
                <CategoryImage category={category} />
                <span>{text(category.name)}</span>
              </button>
            ))}
          </div>
        )}
        {wholesale && (
          <button type="button" className="home-bazar-write" onClick={() => onWrite(true)}>
            <PencilLine size={17} aria-hidden="true" />
            <span>{t('পাইকারি লিস্ট নিজে লিখুন', 'Write your wholesale list')}</span>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        )}
      </section>
    )
  })
}

/** A category's picture; the label below it already names it, so the alt text stays empty. */
function CategoryImage({ category }: { category: HomeCategoryDto }) {
  return category.imageUrl ? <img src={category.imageUrl} alt="" loading="lazy" decoding="async" /> : <span className="home-category-blank" aria-hidden="true" />
}

/** Staff's banners: one stays still, two or more slide. */
function HomeBanners({ banners }: { banners: HomeBannerDto[] }) {
  const { t, text } = useLang()
  const paths = usePaths()
  const link = (target: HomeBannerTarget) => (target === 'offers' ? paths.offers : paths.service(target))
  const slides: Slide[] = banners.map(banner => ({
    key: banner.id,
    offer: false,
    tone: banner.target && banner.target !== 'offers' ? `svc-${banner.target}` : banner.target === 'offers' ? 'tone-orange' : 'svc-bazar',
    image: banner.imageUrl ? { src: banner.imageUrl } : null,
    title: text(banner.title),
    subtitle: banner.body ? text(banner.body) : '',
    href: banner.target ? link(banner.target) : undefined,
    cta: banner.target ? (banner.cta ? text(banner.cta) : t('এখনই অর্ডার করুন', 'Order now')) : undefined,
  }))
  return <Carousel slides={slides} label={t('ব্যানার', 'Banners')} className="home-banners" />
}

/** The delivery location (আমার লোকেশন) at the top; a tap changes it on the map, as in Profile. */
function LocationRow() {
  const { t } = useLang()
  const { user } = useSession()
  const saveLocation = useSaveMyLocation()
  const [open, setOpen] = useState(false)
  const location = user.location
  return (
    <>
      <button type="button" className="home-location" onClick={() => setOpen(true)}>
        <MapPin size={18} aria-hidden="true" />
        <span>
          <small>{t('ডেলিভারি লোকেশন', 'Delivery location')}</small>
          <strong>{location ? shortArea(location.address) : t('ম্যাপে লোকেশন দিন', 'Set your location')}</strong>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <LocationSheet
          title={t('আমার লোকেশন', 'My location')}
          initial={locationInput(location)}
          submitLabel={t('সেভ করুন', 'Save')}
          onSubmit={saveLocation}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

/**
 * "কী খুঁজছেন?": suggests the services, categories and bazar products that match (a product goes on
 * the list with its usual quantity; one with varieties shows each with its price, to add that one),
 * and always offers to put the words on the bazar list (Enter does that too). Once the customer has
 * chosen পাইকারি, it finds only what is also sold so, without the (retail) prices, as on the list itself.
 */
function HomeSearch({
  categories,
  onAdd,
  onCategory,
}: {
  categories: HomeCategoryDto[]
  onAdd: (item?: string | BazarItem) => void
  onCategory: (category: HomeCategoryDto) => void
}) {
  const { t, text } = useLang()
  const paths = usePaths()
  const { wholesale } = useBazarType()
  const listId = useId()
  const [query, setQuery] = useState('')
  const words = query.trim()
  const needle = words.toLocaleLowerCase()
  const matches = (label: Text) => !!needle && (label.bn.includes(words) || label.en.toLocaleLowerCase().includes(needle))
  const services = SERVICE_IDS.filter(service => matches(SERVICE_LABELS[service]) || (SERVICE_KEYWORDS[service] ?? []).some(matches))
  const found = categories.filter(category => matches(category.name) && (!wholesale || category.wholesaleCount > 0))
  const settled = useDebounced(words, DEBOUNCE_MS)
  const products = useProductSuggestions('bazar', settled, wholesale).data ?? []
  const shownProducts = words ? products.slice(0, 5) : []

  return (
    <form
      className="home-search"
      role="search"
      onSubmit={event => {
        event.preventDefault()
        if (words) onAdd(words)
      }}
    >
      <label className="home-search-box">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder={t('কী খুঁজছেন? (মাছ, সবজি, মাংস...)', 'What do you need? (fish, vegetables, meat...)')}
          aria-label={t('খুঁজুন', 'Search')}
          aria-controls={words ? listId : undefined}
          enterKeyHint="go"
        />
      </label>
      {words && (
        <ul className="home-suggestions" id={listId}>
          {services.map(service => {
            const Icon = SERVICE_ICONS[service]
            return (
              <li key={service}>
                <Link className={`svc-${service}`} href={paths.service(service)}>
                  <Icon size={17} aria-hidden="true" />
                  {text(SERVICE_LABELS[service])}
                </Link>
              </li>
            )
          })}
          {found.map(category => (
            <li key={category.id}>
              <button type="button" className={`tone-${category.tone}`} onClick={() => onCategory(category)}>
                <CategoryImage category={category} />
                {text(category.name)}
              </button>
            </li>
          ))}
          {shownProducts.map(product => {
            const name = text(product.name)
            const varieties = varietiesOf(product)
            if (varieties.length) {
              // The product once, then a line per variety with its price.
              return (
                <li key={product.id} className="svc-bazar home-suggestion-group">
                  <div className="home-suggestion-head">
                    <ProductThumb product={product} className="home-suggestion-photo" />
                    <span>
                      {name}
                      {product.quantity && !wholesale && <small>{t(`দর প্রতি ${product.quantity}`, `Prices per ${product.quantity}`)}</small>}
                    </span>
                  </div>
                  {varieties.map((variant, index) => {
                    const label = varietyLabel(variant.variety, t)
                    const price = wholesale ? '' : varietyPrice(variant, t)
                    const what = [name, label, price].filter(Boolean).join(', ')
                    return (
                      <button
                        key={index}
                        type="button"
                        className="home-suggestion-variant"
                        aria-label={t(`বাজারের লিস্টে যোগ করুন: ${what}`, `Add to the bazar list: ${what}`)}
                        onClick={() => onAdd(productItem(product, name, variant.variety ?? ''))}
                      >
                        <span>{label}</span>
                        {price && <b>{price}</b>}
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    )
                  })}
                </li>
              )
            }
            const details = productDetails(wholesale ? unpriced(product) : product)
            return (
              <li key={product.id}>
                <button type="button" className="svc-bazar home-suggestion-product" onClick={() => onAdd(productItem(product, name))}>
                  <ProductThumb product={product} className="home-suggestion-photo" />
                  <span>
                    {name}
                    {details && <small>{details}</small>}
                  </span>
                  <Plus size={16} aria-hidden="true" />
                </button>
              </li>
            )
          })}
          <li>
            <button type="button" className="svc-bazar" onClick={() => onAdd(words)}>
              <Plus size={17} aria-hidden="true" />
              {t(`বাজারের লিস্টে যোগ করুন: “${words}”`, `Add “${words}” to the bazar list`)}
            </button>
          </li>
        </ul>
      )}
    </form>
  )
}

/** The services with their pictures and live charges (the bottom nav names them too), so it shows before the content has loaded too. */
function HomeServices({ heading, images }: { heading?: Text | undefined; images?: Record<(typeof SERVICE_IDS)[number], string> | undefined }) {
  const { t, text } = useLang()
  const paths = usePaths()
  const { catalog } = useSession()
  const charges = useServiceCharges(catalog.pricing)
  return (
    <section className="home-section" aria-labelledby="home-services">
      <div className="home-section-head">
        <h2 id="home-services">{heading ? text(heading) : t('আমাদের সেবা', 'Our services')}</h2>
      </div>
      <div className="home-services">
        {SERVICE_IDS.map(service => {
          const Icon = SERVICE_ICONS[service]
          return (
            <Link key={service} className={`home-service svc-${service}`} href={paths.service(service)}>
              {images ? (
                <img className="home-service-photo" src={images[service]} alt="" loading="lazy" decoding="async" />
              ) : (
                <span className="home-service-photo home-service-icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
              )}
              <strong>{text(SERVICE_LABELS[service])}</strong>
              {charges && <small>{charges[service]}</small>}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function HomeOffers({ heading }: { heading: Text }) {
  const { t, text } = useLang()
  const paths = usePaths()
  const offers = useOffers().data ?? []
  return (
    <section className="home-section" aria-labelledby="home-offers">
      <div className="home-section-head">
        <h2 id="home-offers">{text(heading)}</h2>
        <Link className="home-see-all" href={paths.offers}>
          {t('সব দেখুন', 'See all')}
          <ChevronRight size={15} />
        </Link>
      </div>
      <div className="home-offers">
        {offers.map(offer => (
          <OfferCard key={offer.id} offer={offer} paths={paths} />
        ))}
      </div>
    </section>
  )
}
