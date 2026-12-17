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

/** What a suggestion shows under its name: "1 কেজি · দেশি · ৳350" or "Beximco · জ্বর". */
export const productDetails = (product: ProductDto) =>
  [product.quantity, product.variety, product.company, product.category, product.price === null ? null : `৳${product.price}`].filter(Boolean).join(' · ')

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
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const query = useDebounced(value.trim(), DEBOUNCE_MS)
  const suggestions = useProductSuggestions(service, open ? query : '')
  // A list that is just the box's own text adds nothing.
  const items = (suggestions.data ?? []).filter(product => text(product.name) !== value.trim() || productDetails(product))
  const shown = open && query.length > 0 && value.trim().length > 0 && items.length > 0

  const pick = (product: ProductDto) => {
    onPick(product)
    setOpen(false)
    setActive(-1)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!shown) return setOpen(true)
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive(current => (current + step + items.length) % items.length)
    } else if (event.key === 'Enter' && shown && active >= 0 && items[active]) {
      event.preventDefault()
      pick(items[active])
    } else if (event.key === 'Escape' && shown) {
      event.preventDefault()
      setOpen(false)
    }
  }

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
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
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
