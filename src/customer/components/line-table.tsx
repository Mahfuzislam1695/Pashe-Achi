'use client'

import type { ListService, ProductDto } from '@/shared'
import { Plus } from 'lucide-react'

import { useLang } from '@/customer/lib/i18n'
import { ProductSuggestInput } from './product-suggest'

export type Row = Record<string, string>
/** `disabled` shows a column the customer can't fill (the rate, which staff send in their quote). */
export type Column = { key: string; label: string; placeholder?: string; numeric?: boolean; optional?: boolean; disabled?: boolean }

/** A table always shows at least this many rows; empty ones are ignored when the order is sent. */
const MIN_ROWS = 3

const hasValue = (value: string | undefined) => !!value?.trim()

/** A row is "started" once any box has text; started rows must have every required box filled. */
export const isRowStarted = (row: Row) => Object.values(row).some(hasValue)
export const isRowComplete = (row: Row | undefined, columns: Column[]) => !!row && columns.every(column => column.optional || column.disabled || hasValue(row[column.key]))

/**
 * The row boxes a picked product fills, when they are empty (the name is always set). The row also
 * keeps the product's id and, for a priced bazar product, its price, which the দর box shows; typing
 * in the item box drops both, so the customer's own item has no price.
 */
const PRODUCT_FIELDS = ['quantity', 'variety', 'company', 'category'] as const satisfies readonly (keyof ProductDto)[]

/**
 * Numbered rows (bazar list, medicines). A table shows at least three rows; "add more" is always
 * shown, and is enabled once every required box in the last row is filled. With `suggest`, the
 * `name` box suggests that service's products; picking one fills the row's empty boxes, and its
 * price (if any) shows in the disabled price column.
 */
export function LineTable({
  columns,
  template,
  rows,
  onChange,
  addLabel,
  suggest,
}: {
  columns: Column[]
  template: string
  rows: Row[]
  onChange: (rows: Row[]) => void
  addLabel: string
  suggest?: ListService
}) {
  const { t, text, rowNumber } = useLang()
  // The draft may hold fewer rows (a new form, one reset after an order, items added from Home);
  // the missing ones are shown empty and become real rows once typed into.
  const shown = rows.length >= MIN_ROWS ? rows : [...rows, ...Array.from({ length: MIN_ROWS - rows.length }, (): Row => ({}))]
  const update = (index: number, key: string, value: string) =>
    onChange(
      shown.map((row, i) => {
        if (i !== index) return row
        const next: Row = { ...row, [key]: value }
        // The customer's own text in the item box is no longer the picked product, nor its price.
        if (key === 'name') {
          delete next.productId
          delete next.price
        }
        return next
      }),
    )
  const pick = (index: number, product: ProductDto) =>
    onChange(
      shown.map((row, i) => {
        if (i !== index) return row
        const filled: Row = { ...row, name: text(product.name), productId: product.id }
        if (product.price === null) delete filled.price
        else filled.price = String(product.price)
        for (const field of PRODUCT_FIELDS) {
          const value = product[field]
          if (value && columns.some(column => column.key === field && !column.disabled) && !hasValue(row[field])) filled[field] = value
        }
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
      {shown.map((row, index) => (
        <div className="line-row" key={index}>
          <span className="line-no">{rowNumber(index)}</span>
          {columns.map(column =>
            suggest && column.key === 'name' ? (
              <ProductSuggestInput
                key={column.key}
                service={suggest}
                label={`${column.label} ${rowNumber(index)}`}
                placeholder={column.placeholder}
                value={row.name ?? ''}
                onChange={value => update(index, 'name', value)}
                onPick={product => pick(index, product)}
              />
            ) : column.disabled ? (
              // The price staff send, or a picked product's price: shown, never typed.
              <input
                key={column.key}
                aria-label={`${column.label} ${rowNumber(index)}${hasValue(row[column.key]) ? `: ৳${row[column.key]}` : ''}`}
                title={hasValue(row[column.key]) ? `${column.label}: ৳${row[column.key]}` : undefined}
                className={hasValue(row[column.key]) ? 'priced' : undefined}
                type="text"
                placeholder={column.placeholder}
                disabled
                tabIndex={-1}
                value={hasValue(row[column.key]) ? `৳${row[column.key]}` : ''}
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
      ))}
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
