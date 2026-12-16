'use client'

import { isApiError } from '@/api-client'
import { ArrowLeft, Check, ChevronRight, Plus, Search, ShoppingBasket } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { productDetails, ProductThumb } from '@/customer/components/product-suggest'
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
 * quantity, and the way to the list. Staff still price the list; the customer can write anything else
 * on it. The bar replaces the Chat/Call dock here.
 */
export function CategoryScreen({ id }: { id: string }) {
  const { t, text, digits } = useLang()
  const paths = usePaths()
  const page = useCategoryProducts(id)
  const picks = useBazarPicks()
  const [filter, setFilter] = useState('')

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
          <h1 id="category-title">{text(category.name)}</h1>
          <small>{t(`${digits(products.length)} টি পণ্য · যোগ করলে বাজারের লিস্টে যাবে`, `${products.length} items · added ones go on your bazar list`)}</small>
        </div>
      </header>

      {products.length >= FILTER_FROM && (
        <label className="category-filter">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={filter} onChange={event => setFilter(event.target.value)} placeholder={t(`${text(category.name)} থেকে খুঁজুন`, `Search ${text(category.name)}`)} aria-label={t('খুঁজুন', 'Search')} />
        </label>
      )}

      {products.length === 0 && <p className="empty-note">{t('এখানে এখনো কোনো পণ্য নেই।', 'Nothing here yet.')}</p>}
      {words && shown.length === 0 && <p className="empty-note">{t(`“${words}” পাওয়া যায়নি। নিচে থেকে লিস্টে নিজে লিখে দিন।`, `No “${words}” here. Write it on the list yourself below.`)}</p>}

      <ul className="category-grid">
        {shown.map(product => {
          const name = text(product.name)
          const added = picks.has(name)
          const details = productDetails(product)
          return (
            <li key={product.id} className={`category-item ${added ? 'added' : ''}`}>
              <ProductThumb product={product} className="category-item-photo" />
              <strong>{name}</strong>
              {details && <small>{details}</small>}
              <button
                type="button"
                aria-pressed={added}
                aria-label={added ? t(`${name} লিস্ট থেকে বাদ দিন`, `Take ${name} off the list`) : t(`${name} লিস্টে যোগ করুন`, `Add ${name} to the list`)}
                onClick={() => (added ? picks.remove(name) : picks.add(productItem(product, name)))}
              >
                {added ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                {added ? t('লিস্টে আছে', 'On the list') : t('যোগ করুন', 'Add')}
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

/** The bazar form's row of categories with products (the same pages Home's tiles open). */
export function BazarCategories() {
  const { t, text } = useLang()
  const paths = usePaths()
  const categories = (useHomeContent().data?.categories ?? []).filter(category => category.productCount > 0)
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
