'use client'

import { isApiError } from '@/api-client'
import { orderServiceLabel, pickVariant, wholesalePriced } from '@/shared'
import { ArrowLeft, Check, ChevronRight, Plus, Search, ShoppingBasket } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { useBazarType } from '@/customer/components/bazar-type'
import { productDetails, ProductThumb, varietiesOf, varietyLabel, varietyPrice } from '@/customer/components/product-suggest'
import { FormError, LoadingNote } from '@/customer/components/ui'
import { productItem, useBazarPicks } from '@/customer/lib/drafts'
import { useLang } from '@/customer/lib/i18n'
import { usePaths } from '@/customer/lib/paths'
import { errorCode, useCategoryProducts, useHomeContent } from '@/customer/lib/queries'

/** The filter box shows once a page has more products than fit on a phone screen. */
const FILTER_FROM = 7

/**
 * A কাঁচা বাজার category's page (owner's markup: মাছ → রুই, কাতলা, ইলিশ …): the products staff put
 * under the tile on /admin/products, each added to (or taken off) the bazar list with its usual
 * quantity, and the way to the list. A product with varieties lists them with their prices (owner's
 * request: show the varieties); the chosen one goes on the list, and choosing another while it is on
 * the list changes that row. For the পাইকারি list only what is also sold so shows, at its পাইকারি
 * prices; once the customer has chosen পাইকারি or খুচরা, the head says which, since Home opens
 * this page from both of its bazar sections. Opened before that it shows the খুচরা products, so adding one
 * chooses খুচরা. Staff still price the list; the customer can write anything else on it.
 * The bar replaces the Chat/Call dock here.
 */
export function CategoryScreen({ id }: { id: string }) {
  const { t, text, digits } = useLang()
  const paths = usePaths()
  const { wholesale, chosen: typeChosen, choose: chooseType } = useBazarType()
  const page = useCategoryProducts(id, wholesale)
  const picks = useBazarPicks(wholesale)
  const [filter, setFilter] = useState('')
  /** The variety chosen on each card not yet on the list, by product id; the first until one is. */
  const [chosen, setChosen] = useState<Record<string, string>>({})

  if (page.isPending) {
    return (
      <section className="page-card category-page">
        <LoadingNote />
      </section>
    )
  }
  if (page.isError) {
    const gone = isApiError(page.error) && page.error.status === 404
    return (
      <section className="page-card category-page">
        <Link className="category-back" href={paths.home}>
          <ArrowLeft size={16} aria-hidden="true" />
          {t('হোম', 'Home')}
        </Link>
        {gone ? <p className="empty-note">{t('এই ক্যাটাগরিটি আর নেই।', 'This category is no longer available.')}</p> : <FormError code={errorCode(page.error)} />}
        <Link className="primary-button category-own-link" href={paths.service('bazar')}>
          {t('বাজারের লিস্ট লিখুন', 'Write the bazar list')}
        </Link>
      </section>
    )
  }

  const { category, products } = page.data
  const words = filter.trim()
  const needle = words.toLocaleLowerCase()
  const shown = words ? products.filter(product => product.name.bn.includes(words) || product.name.en.toLocaleLowerCase().includes(needle)) : products

  return (
    <section className={`page-card category-page tone-${category.tone}`} aria-labelledby="category-title">
      <Link className="category-back" href={paths.home}>
        <ArrowLeft size={16} aria-hidden="true" />
        {t('হোম', 'Home')}
      </Link>
      <header className="category-head">
        {category.imageUrl ? <img src={category.imageUrl} alt="" /> : <span className="product-blank" aria-hidden="true" />}
        <div>
          {typeChosen && <p className="svc-bazar">{text(orderServiceLabel({ service: 'bazar', wholesale }))}</p>}
          <h1 id="category-title">{text(category.name)}</h1>
          <small>
            {wholesale
              ? t(`${digits(products.length)} টি পণ্য · যোগ করলে পাইকারি লিস্টে যাবে`, `${products.length} items · added ones go on your wholesale list`)
              : t(`${digits(products.length)} টি পণ্য · যোগ করলে বাজারের লিস্টে যাবে`, `${products.length} items · added ones go on your bazar list`)}
          </small>
        </div>
      </header>

      {products.length >= FILTER_FROM && (
        <label className="category-filter">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={filter} onChange={event => setFilter(event.target.value)} placeholder={t(`${text(category.name)} থেকে খুঁজুন`, `Search ${text(category.name)}`)} aria-label={t('খুঁজুন', 'Search')} />
        </label>
      )}

      {products.length === 0 && <p className="empty-note">{wholesale ? t('এখানে এখনো কোনো পাইকারি পণ্য নেই।', 'Nothing sold wholesale here yet.') : t('এখানে এখনো কোনো পণ্য নেই।', 'Nothing here yet.')}</p>}
      {words && shown.length === 0 && <p className="empty-note">{t(`“${words}” পাওয়া যায়নি। নিচে থেকে লিস্টে নিজে লিখে দিন।`, `No “${words}” here. Write it on the list yourself below.`)}</p>}

      <ul className="category-grid">
        {shown.map(product => {
          const name = text(product.name)
          const added = picks.has(name)
          // The prices of this list; what goes on it is the product as it came.
          const priced = wholesale ? wholesalePriced(product) : product
          const varieties = varietiesOf(priced)
          // On the list, its row's variety (priced as the form prices it); else this card's choice.
          const variety = (added ? picks.variety(name) : undefined) ?? chosen[product.id] ?? product.variants[0]?.variety ?? ''
          const checked = varieties.length ? pickVariant(varieties, variety) : null
          const choose = (value: string) => (added ? picks.setVariety(name, value) : setChosen(current => ({ ...current, [product.id]: value })))
          const details = !varieties.length ? productDetails(priced) : product.quantity ? t(`দর প্রতি ${product.quantity}`, `Prices per ${product.quantity}`) : ''
          const onList = checked ? t(`লিস্টে আছে · ${varietyLabel(checked.variety, t)}`, `On the list · ${varietyLabel(checked.variety, t)}`) : t('লিস্টে আছে', 'On the list')
          return (
            <li key={product.id} className={`category-item ${added ? 'added' : ''}`}>
              <ProductThumb product={product} className="category-item-photo" />
              <strong>{name}</strong>
              {details && <small>{details}</small>}
              {varieties.length > 0 && (
                <fieldset className="category-variants" aria-label={t(`${name}: জাত বাছুন`, `${name}: choose a variety`)}>
                  {varieties.map((variant, index) => {
                    const on = variant === checked
                    return (
                      <label key={index} className={on ? 'on' : undefined}>
                        <input type="radio" name={`variety-${product.id}`} checked={on} onChange={() => choose(variant.variety ?? '')} />
                        <span>{varietyLabel(variant.variety, t)}</span>
                        <b>{varietyPrice(variant, t)}</b>
                      </label>
                    )
                  })}
                </fieldset>
              )}
              <button
                type="button"
                aria-pressed={added}
                aria-label={added ? t(`${name} লিস্ট থেকে বাদ দিন`, `Take ${name} off the list`) : t(`${name} লিস্টে যোগ করুন`, `Add ${name} to the list`)}
                onClick={() => {
                  if (added) return picks.remove(name)
                  if (!typeChosen) chooseType(false)
                  picks.add(productItem(product, name, varieties.length ? variety : undefined))
                }}
              >
                {added ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                <span>{added ? onList : t('যোগ করুন', 'Add')}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <p className="category-own">
        {t('যা খুঁজছেন নেই?', "Can't find it?")} <Link href={paths.service('bazar')}>{t('লিস্টে নিজে লিখুন', 'Write it on the list yourself')}</Link>
      </p>

      <div className="category-bar">
        <Link className="category-go" href={paths.service('bazar')}>
          <ShoppingBasket size={18} aria-hidden="true" />
          {t(`বাজারের লিস্টে যান (${digits(picks.count)})`, `Go to the bazar list (${picks.count})`)}
          <ChevronRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

/** The bazar form's row of categories with products of its kind (the same pages Home's tiles open). */
export function BazarCategories() {
  const { t, text } = useLang()
  const paths = usePaths()
  const { wholesale } = useBazarType()
  const categories = (useHomeContent().data?.categories ?? []).filter(category => (wholesale ? category.wholesaleCount : category.productCount) > 0)
  if (!categories.length) return null
  return (
    <nav className="bazar-categories" aria-label={t('ক্যাটাগরি থেকে বাছুন', 'Pick from a category')}>
      <span>{t('ক্যাটাগরি থেকে বাছুন', 'Pick from a category')}</span>
      <ul>
        {categories.map(category => (
          <li key={category.id}>
            <Link className={`tone-${category.tone}`} href={paths.category(category.id)}>
              {category.imageUrl ? <img src={category.imageUrl} alt="" loading="lazy" decoding="async" /> : <span className="product-blank" aria-hidden="true" />}
              {text(category.name)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
