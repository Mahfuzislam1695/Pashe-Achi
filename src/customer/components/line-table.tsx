'use client'

import { bazarLinePrice, type ListService, pickVariant, type PricedProduct, type ProductDto, quantityChoices, quantityFactor, rateLabel, unpriced, varietyKey } from '@/shared'
import { Plus } from 'lucide-react'

import { useLang } from '@/customer/lib/i18n'
import { dropProduct, productRowKeys, rowProduct } from '@/customer/lib/product-rows'
import { type Choice, ChoiceInput } from './choice-input'
import { ProductSuggestInput } from './product-suggest'

export type Row = Record<string, string>
/** `disabled` shows a column the customer can't fill: the price, a picked product's or the one staff send in their quote. */
export type Column = { key: string; label: string; placeholder?: string; numeric?: boolean; optional?: boolean; disabled?: boolean }

/** A table always shows at least this many rows; empty ones are ignored when the order is sent. */
const MIN_ROWS = 3

const hasValue = (value: string | undefined) => !!value?.trim()

/** A row is "started" once any box has text; started rows must have every required box filled. */
export const isRowStarted = (row: Row) => Object.values(row).some(hasValue)
export const isRowComplete = (row: Row | undefined, columns: Column[]) => !!row && columns.every(column => column.optional || column.disabled || hasValue(row[column.key]))

/**
 * The row boxes a picked product fills, when they are empty (the name is always set; `variety` is
 * its first variety, or the one picked from the suggestions, which replaces the box's text). The row
 * also keeps what its price needs (lib/product-rows.ts); typing in the item box drops that, so the
 * customer's own item has no price.
 */
const PRODUCT_FIELDS = ['quantity', 'variety', 'company', 'category'] as const satisfies readonly (keyof ProductDto)[]

/** The quantity box's quick picks for a picked product, each with its price for the row's variety; larger ones on a পাইকারি list. */
function quantityPicks(product: PricedProduct, row: Row, wholesale: boolean): Choice[] {
  const asked = quantityFactor(row.quantity, product.quantity)
  return quantityChoices(product.quantity, wholesale).map(value => {
    const price = bazarLinePrice(product, { quantity: value, variety: row.variety })
    return { value, hint: price === null ? undefined : `৳${price}`, current: asked !== null && quantityFactor(value, product.quantity) === asked }
  })
}

/** The variety box's quick picks: the product's named varieties, each with its price for the product's quantity, or `later`. */
function varietyPicks(product: PricedProduct, row: Row, later: string | undefined): Choice[] {
  return product.variants.flatMap(variant =>
    variant.variety
      ? [{ value: variant.variety, hint: variant.price === null ? later : rateLabel(variant.price, product.quantity), current: varietyKey(variant.variety) === varietyKey(row.variety) }]
      : [],
  )
}

/**
 * Numbered rows (bazar list, medicines). A table shows at least three rows; "add more" is always
 * shown, and is enabled once every required box in the last row is filled. With `suggest`, the
 * `name` box suggests that service's products; picking one fills the row's empty boxes. On a bazar
 * row picked from the products, the quantity and variety boxes offer quick picks with their prices,
 * and the disabled price column shows the row's price (the variety's price times the amount), or
 * the variety's rate while the amount can't be read. A `wholesale` (পাইকারি) bazar list shows no
 * prices anywhere (the rows keep them, so they are back on a retail list) and offers larger amounts.
 */
export function LineTable({
  columns,
  template,
  rows,
  onChange,
  addLabel,
  suggest,
  wholesale = false,
}: {
  columns: Column[]
  template: string
  rows: Row[]
  onChange: (rows: Row[]) => void
  addLabel: string
  suggest?: ListService
  wholesale?: boolean
}) {
  const { t, text, rowNumber } = useLang()
  // The draft may hold fewer rows (a new form, one reset after an order, items added from Home);
  // the missing ones are shown empty and become real rows once typed into.
  const shown = rows.length >= MIN_ROWS ? rows : [...rows, ...Array.from({ length: MIN_ROWS - rows.length }, (): Row => ({}))]
  const update = (index: number, key: string, value: string) =>
    onChange(
      shown.map((row, i) => {
        if (i !== index) return row
        // The customer's own text in the item box is no longer the picked product, nor its price.
        return key === 'name' ? { ...dropProduct(row), name: value } : { ...row, [key]: value }
      }),
    )
  const pick = (index: number, product: ProductDto, variety?: string) =>
    onChange(
      shown.map((row, i) => {
        if (i !== index) return row
        const filled: Row = { ...dropProduct(row), name: text(product.name), ...productRowKeys(product) }
        for (const field of PRODUCT_FIELDS) {
          const value = product[field]
          if (value && columns.some(column => column.key === field && !column.disabled) && !hasValue(row[field])) filled[field] = value
        }
        // A variety picked from the suggestions is the customer's choice ('' its plain row).
        if (variety !== undefined && columns.some(column => column.key === 'variety')) filled.variety = variety
        return filled
      }),
    )
  const canAdd = isRowComplete(shown[shown.length - 1], columns)
  return (
    <div className="line-table" style={{ '--cols': template } as React.CSSProperties}>
      <div className="line-head" aria-hidden="true">
        <span />
        {columns.map(column => (
          <span key={column.key}>{column.label}</span>
        ))}
      </div>
      {/* Rows are only ever appended, so the index is a stable key. */}
      {shown.map((row, index) => {
        // Bazar rows picked from the products get quick picks and a price.
        const picked = suggest === 'bazar' ? rowProduct(row) : null
        const product = picked && wholesale ? unpriced(picked) : picked
        const price = product ? bazarLinePrice(product, { quantity: row.quantity, variety: row.variety }) : null
        const variant = product ? pickVariant(product.variants, row.variety) : null
        // A price known for the variety but not the amount ("বড় দেখে"): the rate, for staff to price the line.
        const shownPrice = price !== null ? `৳${price}` : product && variant?.price != null ? rateLabel(variant.price, product.quantity) : ''
        const varieties = product ? varietyPicks(product, row, wholesale ? undefined : t('দর পরে', 'priced later')) : []
        return (
          <div className="line-row" key={index}>
            <span className="line-no">{rowNumber(index)}</span>
            {columns.map(column =>
              suggest && column.key === 'name' ? (
                <ProductSuggestInput
                  key={column.key}
                  service={suggest}
                  hidePrices={wholesale}
                  label={`${column.label} ${rowNumber(index)}`}
                  placeholder={column.placeholder}
                  value={row.name ?? ''}
                  onChange={value => update(index, 'name', value)}
                  onPick={(chosen, variety) => pick(index, chosen, variety)}
                />
              ) : product && column.key === 'quantity' ? (
                <ChoiceInput
                  key={column.key}
                  label={`${column.label} ${rowNumber(index)}`}
                  placeholder={column.placeholder}
                  value={row.quantity ?? ''}
                  onChange={value => update(index, 'quantity', value)}
                  choices={quantityPicks(product, row, wholesale)}
                />
              ) : product && column.key === 'variety' && varieties.length > 0 ? (
                <ChoiceInput
                  key={column.key}
                  label={`${column.label} ${rowNumber(index)}`}
                  placeholder={column.placeholder}
                  value={row.variety ?? ''}
                  onChange={value => update(index, 'variety', value)}
                  choices={varieties}
                  alignEnd
                />
              ) : column.disabled ? (
                // A picked product's price (or rate), or nothing: shown, never typed. Staff send the rest.
                <input
                  key={column.key}
                  aria-label={`${column.label} ${rowNumber(index)}${shownPrice ? `: ${shownPrice}` : ''}`}
                  title={shownPrice ? `${column.label}: ${shownPrice}` : undefined}
                  className={price !== null ? 'priced' : shownPrice ? 'priced rate' : undefined}
                  type="text"
                  placeholder={column.placeholder}
                  disabled
                  tabIndex={-1}
                  value={shownPrice}
                  readOnly
                />
              ) : (
                <input
                  key={column.key}
                  aria-label={`${column.label} ${rowNumber(index)}`}
                  type={column.numeric ? 'number' : 'text'}
                  inputMode={column.numeric ? 'numeric' : undefined}
                  min={column.numeric ? 0 : undefined}
                  step={column.numeric ? 1 : undefined}
                  placeholder={column.placeholder}
                  value={row[column.key] ?? ''}
                  onChange={e => update(index, column.key, e.target.value)}
                />
              ),
            )}
          </div>
        )
      })}
      <button
        type="button"
        className="add-row"
        disabled={!canAdd}
        title={canAdd ? undefined : t('আগে শেষ সারিটি পূরণ করুন', 'Fill the last row first')}
        onClick={() => onChange([...shown, {}])}
      >
        <Plus size={15} />
        {addLabel}
      </button>
    </div>
  )
}
