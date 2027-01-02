'use client'

import { type ListService, type ProductDto, type ProductVariantDto, wholesalePriced } from '@/shared'
import { ShoppingBasket } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useLang } from '@/customer/lib/i18n'
import { useProductSuggestions } from '@/customer/lib/queries'

/** How long typing must pause before the box asks for suggestions. */
export const DEBOUNCE_MS = 200

/** `value`, once it has stopped changing for `delay` ms. */
export function useDebounced(value: string, delay: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

/** A product's picture, or a tile in its category's colour. The name beside it already says what it is. */
export function ProductThumb({ product, className }: { product: Pick<ProductDto, 'imageUrl'>; className?: string }) {
  return product.imageUrl ? (
    <img className={className} src={product.imageUrl} alt="" loading="lazy" decoding="async" />
  ) : (
    <span className={`${className ?? ''} product-blank`} aria-hidden="true">
      <ShoppingBasket size={22} />
    </span>
  )
}

/**
 * What a suggestion shows under its name: "1 কেজি · দেশি · ৳350", "1 কেজি · ৳300–৳480" (a product
 * with several varieties, the cheapest to the dearest) or "1 পাতা · Beximco · জ্বর".
 */
export function productDetails(product: ProductDto) {
  const prices = product.variants.flatMap(variant => (variant.price === null ? [] : [variant.price]))
  const [low, high] = [Math.min(...prices), Math.max(...prices)]
  const price = !prices.length ? null : low === high ? `৳${low}` : `৳${low}–৳${high}`
  const variety = product.variants.length === 1 ? product.variants[0]?.variety : null
  return [product.quantity, variety, product.company, product.category, price].filter(Boolean).join(' · ')
}

type Translate = (bn: string, en: string) => string

/**
 * A product's varieties when the customer has a choice to make (two or more), for the suggestions,
 * Home search and category cards to list one by one; none for a product with one or no variety.
 */
export const varietiesOf = (product: ProductDto): ProductVariantDto[] => (product.variants.length > 1 ? product.variants : [])

/** A variety's name; the product's plain row among named ones is সাধারণ. */
export const varietyLabel = (variety: string | null, t: Translate) => variety?.trim() || t('সাধারণ', 'Regular')

/** A variety's price for the product's quantity, or that staff price it. */
export const varietyPrice = (variant: ProductVariantDto, t: Translate) => (variant.price === null ? t('দর পরে', 'priced later') : `৳${variant.price}`)

/** What a suggestion picks: a product, or one of its varieties ('' for its plain row). */
export type ProductChoice = { product: ProductDto; variety?: string }

/**
 * The list half of a combobox: which option is highlighted, ↑/↓ to move, Enter to pick, Esc to close.
 * The item boxes (ProductSuggestInput) and the quantity and variety boxes (ChoiceInput) share it.
 */
export function useListbox<T>(onPick: (item: T) => void) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const pick = (item: T) => {
    onPick(item)
    setOpen(false)
    setActive(-1)
  }
  /** `shown`: whether the list is on screen now. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>, items: readonly T[], shown: boolean) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!shown) return setOpen(true)
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive(current => (current + step + items.length) % items.length)
    } else if (event.key === 'Enter' && shown && active >= 0) {
      const item = items[active]
      if (item === undefined) return
      event.preventDefault()
      pick(item)
    } else if (event.key === 'Escape' && shown) {
      event.preventDefault()
      setOpen(false)
    }
  }
  /** Typing shows the list again, with nothing highlighted. */
  const reopen = () => {
    setOpen(true)
    setActive(-1)
  }
  return { open, setOpen, active, setActive, pick, onKeyDown, reopen }
}

/**
 * The item box of the bazar and medicine lists: a plain text box that suggests the products staff
 * set up (/admin/products) as the customer types (an ARIA combobox: ↑/↓ to move, Enter to pick, Esc
 * to close). A product with varieties shows once, with each variety its own option and price (owner's
 * request: show the varieties), so picking one fills the variety too. Picking hands the product and
 * the variety to `onPick`; typing anything else works as before. On a পাইকারি list
 * (`wholesale`) only what is also sold পাইকারি is suggested, at its পাইকারি prices.
 */
export function ProductSuggestInput({
  service,
  value,
  onChange,
  onPick,
  label,
  placeholder,
  wholesale = false,
}: {
  service: ListService
  value: string
  onChange: (value: string) => void
  onPick: (product: ProductDto, variety?: string) => void
  label: string
  placeholder?: string | undefined
  wholesale?: boolean
}) {
  const { t, text } = useLang()
  const listId = useId()
  const { open, setOpen, active, setActive, pick, onKeyDown, reopen } = useListbox<ProductChoice>(choice => onPick(choice.product, choice.variety))
  const query = useDebounced(value.trim(), DEBOUNCE_MS)
  const suggestions = useProductSuggestions(service, open ? query : '', wholesale)
  // A list that is just the box's own text adds nothing.
  const products = (suggestions.data ?? []).filter(product => text(product.name) !== value.trim() || productDetails(product))
  // The options, in order: a product, or each of its varieties. `start` is a product's first option.
  // A pick hands over the product as it came; `shownProduct` has the prices of this list.
  let next = 0
  const groups = products.map(product => {
    const shownProduct = wholesale ? wholesalePriced(product) : product
    const varieties = varietiesOf(shownProduct)
    const start = next
    next += varieties.length || 1
    return { product, shownProduct, varieties, start }
  })
  const items = groups.flatMap(({ product, varieties }): ProductChoice[] => (varieties.length ? varieties.map(variant => ({ product, variety: variant.variety ?? '' })) : [{ product }]))
  const shown = open && query.length > 0 && value.trim().length > 0 && items.length > 0

  // The list scrolls once it is long (a product's varieties); keep the highlighted option in view.
  useEffect(() => {
    if (shown && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [shown, active, listId])

  const option = (index: number, choice: ProductChoice, children: React.ReactNode, extra?: { label: string; className: string }) => (
    <li
      key={index}
      id={`${listId}-${index}`}
      role="option"
      aria-selected={index === active}
      aria-label={extra?.label}
      className={[extra?.className, index === active ? 'active' : ''].filter(Boolean).join(' ') || undefined}
      // Before the box loses focus, which would close the list.
      onMouseDown={event => {
        event.preventDefault()
        pick(choice)
      }}
      onMouseEnter={() => setActive(index)}
    >
      {children}
    </li>
  )

  return (
    <div className="suggest">
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={shown ? listId : undefined}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={event => {
          onChange(event.target.value)
          reopen()
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={event => onKeyDown(event, items, shown)}
      />
      {shown && (
        <ul className="suggest-list" id={listId} role="listbox" aria-label={label}>
          {groups.map(({ product, shownProduct, varieties, start }) => {
            const name = text(product.name)
            if (!varieties.length) {
              const details = productDetails(shownProduct)
              return option(
                start,
                { product },
                <>
                  {product.imageUrl && <ProductThumb product={product} className="suggest-photo" />}
                  <span>
                    <strong>{name}</strong>
                    {details && <small>{details}</small>}
                  </span>
                </>,
              )
            }
            // The product once, then a pickable line per variety with its price.
            const headId = `${listId}-head-${start}`
            return (
              <li key={product.id} role="group" aria-labelledby={headId} className="suggest-group">
                <div className="suggest-head" id={headId} onMouseDown={event => event.preventDefault()}>
                  {product.imageUrl && <ProductThumb product={product} className="suggest-photo" />}
                  <span>
                    <strong>{name}</strong>
                    {product.quantity && <small>{t(`দর প্রতি ${product.quantity}`, `Prices per ${product.quantity}`)}</small>}
                  </span>
                </div>
                <ul role="none">
                  {varieties.map((variant, offset) => {
                    const label = varietyLabel(variant.variety, t)
                    const price = varietyPrice(variant, t)
                    return option(
                      start + offset,
                      { product, variety: variant.variety ?? '' },
                      <>
                        <strong>{label}</strong>
                        <span className="choice-price">{price}</span>
                      </>,
                      { label: [name, label, price].join(', '), className: 'suggest-variant' },
                    )
                  })}
                </ul>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
