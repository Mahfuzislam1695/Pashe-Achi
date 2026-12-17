'use client'

import type { ListService, ProductDto } from '@/shared'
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
 * to close). Picking one hands it to `onPick`; typing anything else works as before.
 */
export function ProductSuggestInput({
  service,
  value,
  onChange,
  onPick,
  label,
  placeholder,
}: {
  service: ListService
  value: string
  onChange: (value: string) => void
  onPick: (product: ProductDto) => void
  label: string
  placeholder?: string | undefined
}) {
  const { text } = useLang()
  const listId = useId()
  const { open, setOpen, active, setActive, pick, onKeyDown, reopen } = useListbox(onPick)
  const query = useDebounced(value.trim(), DEBOUNCE_MS)
  const suggestions = useProductSuggestions(service, open ? query : '')
  // A list that is just the box's own text adds nothing.
  const items = (suggestions.data ?? []).filter(product => text(product.name) !== value.trim() || productDetails(product))
  const shown = open && query.length > 0 && value.trim().length > 0 && items.length > 0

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
          {items.map((product, index) => {
            const details = productDetails(product)
            return (
              <li
                key={product.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'active' : undefined}
                // Before the box loses focus, which would close the list.
                onMouseDown={event => {
                  event.preventDefault()
                  pick(product)
                }}
                onMouseEnter={() => setActive(index)}
              >
                {product.imageUrl && <ProductThumb product={product} className="suggest-photo" />}
                <span>
                  <strong>{text(product.name)}</strong>
                  {details && <small>{details}</small>}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
