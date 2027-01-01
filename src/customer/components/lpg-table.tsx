'use client'

import { exactLpg, lpgCylinder, lpgLinePrice, type LpgProductDto, type LpgProductsDto, type LpgSearchable, lpgSize, MAX_LPG_COUNT, NEW_CYLINDER_LABEL, searchLpg } from '@/shared'
import { Plus } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useLang } from '@/customer/lib/i18n'

import { useListbox } from './product-suggest'

/** A gas row, or the new-cylinder one: a company and size (`choiceKey`; '' before anything is chosen) and how many. */
export type GasRow = { choice: string; count: number }
/** The accessory rows' input by product id: the size chosen (null is the first one) and how many (0: not needed). */
export type AccessoryRows = Record<string, { choice: string | null; count: number }>
/** One thing LPG sells: a product in one size, at its exact price; `names`, `keywords` and `size` are what the search reads. */
export type LpgChoice = LpgSearchable & { key: string; productId: string; variety: string | null; name: string; label: string; unitPrice: number; newCylinder: boolean }
/** A line of the order: what is chosen and how many. */
export type LpgPick = { choice: LpgChoice; count: number }

/** The sketch's first two gas rows. */
export const EMPTY_GAS: GasRow[] = [
  { choice: '', count: 1 },
  { choice: '', count: 1 },
]
/** The sketch's fourth row, before a company is chosen. */
export const EMPTY_CYLINDER: GasRow = { choice: '', count: 0 }
const COUNTS = Array.from({ length: MAX_LPG_COUNT }, (_, index) => index + 1)

const choiceKey = (productId: string, variety: string | null) => `${productId}|${variety ?? ''}`

/** A product's sizes as choices, worded as on the owner's sketch: "আই গ্যাস = 12 kg". With `newCylinder`, the sizes that come as one, at that price. */
const choicesOf = (product: LpgProductDto, name: string, newCylinder = false): LpgChoice[] =>
  product.variants.flatMap(({ variety }) => {
    const unitPrice = newCylinder ? lpgCylinder(product.variants, variety)?.cylinderPrice : lpgSize(product.variants, variety)?.price
    if (!unitPrice) return []
    const label = variety ? `${name} = ${variety}` : name
    return [{ key: choiceKey(product.id, variety), productId: product.id, variety, name, label, unitPrice, newCylinder, names: [product.name.bn, product.name.en], keywords: product.keywords, size: variety }]
  })

/** What the form sells now, and the lines the customer chose from it, at today's prices. A choice staff took away counts as nothing. */
export function useLpgChoices(products: LpgProductsDto | undefined, gasRows: GasRow[], cylinderRow: GasRow, accessoryRows: AccessoryRows) {
  const { text } = useLang()
  const gas = (products?.gas ?? []).flatMap(product => choicesOf(product, text(product.name)))
  const cylinders = (products?.gas ?? []).flatMap(product => choicesOf(product, text(product.name), true))
  const cylinder = cylinders.find(option => option.key === cylinderRow.choice)
  const accessories = (products?.accessories ?? []).flatMap(product => {
    const choices = choicesOf(product, text(product.name))
    if (!choices.length) return []
    const row = accessoryRows[product.id]
    return [{ product, choices, chosen: choices.find(choice => choice.key === row?.choice) ?? choices[0]!, count: row?.count ?? 0 }]
  })
  // Never more gas rows than there are gases to choose. When staff took some away, the rows without a
  // gas go first, so a line of the bill is always on the screen.
  const known = (row: GasRow) => gas.some(option => option.key === row.choice)
  const rows = gasRows.length > gas.length ? [...gasRows.filter(known), ...gasRows.filter(row => !known(row))].slice(0, gas.length) : gasRows
  const picks: LpgPick[] = [
    ...rows.flatMap(row => {
      const choice = gas.find(option => option.key === row.choice)
      return choice ? [{ choice, count: row.count }] : []
    }),
    ...(cylinder && cylinderRow.count > 0 ? [{ choice: cylinder, count: cylinderRow.count }] : []),
    ...accessories.flatMap(({ chosen, count }) => (count > 0 ? [{ choice: chosen, count }] : [])),
  ]
  return { gas, cylinders, cylinder, accessories, rows, picks }
}

/**
 * A company-and-size box (owner's request: like রুই মাছ, writing it brings the price): type a name or
 * the kg in either language and pick from the list, each with its price. It holds only what is sold: a
 * full name typed out is taken as picked, an emptied box is no choice, and any other text goes back to
 * the choice when the box is left. An ARIA combobox: ↑/↓ to move, Enter to pick, Esc to close.
 */
function LpgSearch({ options, chosen, taken, onChoose, label, placeholder }: { options: LpgChoice[]; chosen: LpgChoice | undefined; taken?: (choice: LpgChoice) => boolean; onChoose: (choice: LpgChoice | null) => void; label: string; placeholder: string }) {
  const { t } = useLang()
  const listId = useId()
  /** What is being typed; null shows the choice. */
  const [typed, setTyped] = useState<string | null>(null)
  const { open, setOpen, active, setActive, pick, onKeyDown, reopen } = useListbox<LpgChoice>(choice => {
    setTyped(null)
    onChoose(choice)
  })
  const found = searchLpg(options, typed ?? '')
  // A gas another row has can't be picked twice: the count is there for more of the same.
  const free = found.filter(choice => !taken?.(choice))
  const shown = open && free.length > 0

  // The list is long; keep the highlighted option in view.
  useEffect(() => {
    if (shown && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [shown, active, listId])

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
        value={typed ?? chosen?.label ?? ''}
        onChange={event => {
          const text = event.target.value
          setTyped(text)
          reopen()
          if (!text.trim()) return onChoose(null)
          const exact = exactLpg(options, text)
          if (exact && !taken?.(exact)) onChoose(exact)
        }}
        // Ready to be typed over.
        onFocus={event => {
          event.target.select()
          setOpen(true)
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false)
          setActive(-1)
          setTyped(null)
        }}
        onKeyDown={event => onKeyDown(event, free, shown)}
      />
      {shown && (
        <ul className="suggest-list choice-list lpg-list" id={listId} role="listbox" aria-label={label}>
          {free.map((choice, index) => (
            <li
              key={choice.key}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              aria-label={[choice.name, choice.variety, `৳${choice.unitPrice}`].filter(Boolean).join(', ')}
              className={[index === active ? 'active' : '', choice.key === chosen?.key ? 'current' : ''].filter(Boolean).join(' ') || undefined}
              // Before the box loses focus, which would close the list.
              onMouseDown={event => {
                event.preventDefault()
                pick(choice)
              }}
              onMouseEnter={() => setActive(index)}
            >
              <strong>{choice.name}</strong>
              {choice.variety && <span className="lpg-size">{choice.variety}</span>}
              <span className="choice-price">{`৳${choice.unitPrice}`}</span>
            </li>
          ))}
        </ul>
      )}
      {open && !!typed?.trim() && !free.length && (
        <p className="suggest-list lpg-none" role="status">
          {found.length ? t('এটি আগের সারিতে আছে', 'Already in another row') : t('এই নামে বা কেজিতে কিছু নেই', 'Nothing with this name or kg')}
        </p>
      )}
    </div>
  )
}

/**
 * The LPG order as the owner sketched it: রিফিল LPG নির্বাচন · সংখ্যা · গ্যাসের মূল্য, numbered in one list.
 * First the gas rows (a company and size, each at most once; "add more" for the next), then the fixed
 * rows, their names always printed: the first accessory (রেগুলেটর), নতুন সিলিন্ডার + গ্যাস (a company and size
 * too, at its own price) and the other accessories (পাইপ). Prices are the products' own and are never
 * typed: a row shows its price for the count, or the price of one while the count is 0.
 */
export function LpgTable({
  gas,
  cylinders,
  cylinder,
  accessories,
  rows,
  cylinderRow,
  accessoryRows,
  onGasRows,
  onCylinderRow,
  onAccessoryRows,
}: Omit<ReturnType<typeof useLpgChoices>, 'picks'> & {
  cylinderRow: GasRow
  accessoryRows: AccessoryRows
  onGasRows: (rows: GasRow[]) => void
  onCylinderRow: (row: GasRow) => void
  onAccessoryRows: (rows: AccessoryRows) => void
}) {
  const { t, text, rowNumber } = useLang()
  const chooseLabel = t('রিফিল LPG নির্বাচন', 'Choose refill LPG')
  const placeholder = t('কোম্পানি বা কেজি', 'Company or kg')
  // "2 pcs" in Bangla too, as the owner's sketch has it.
  const pieces = (count: number) => `${count} pcs`
  const setGas = (index: number, patch: Partial<GasRow>) => onGasRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const setAccessory = (id: string, patch: Partial<AccessoryRows[string]>) => onAccessoryRows({ ...accessoryRows, [id]: { ...(accessoryRows[id] ?? { choice: null, count: 0 }), ...patch } })
  const chosen = (row: GasRow | undefined) => gas.find(option => option.key === row?.choice)
  const canAdd = !!chosen(rows[rows.length - 1])
  const price = (choice: LpgChoice, count: number) => (
    <output className={`lpg-price ${count ? '' : 'rate'}`} aria-label={count ? t('মূল্য', 'Price') : t('একটির মূল্য', 'Price of one')}>
      {/* ৳ in both languages, as in the bazar list: it keeps the narrow column on one line. */}
      {`৳${count ? lpgLinePrice({ unitPrice: choice.unitPrice, count }) : choice.unitPrice}`}
    </output>
  )

  const blank = <span className="lpg-price blank">৳</span>
  /** How many: `from` 0 (not needed) in the fixed rows, 1 in a gas row; closed until there is a choice. */
  const countBox = (choice: LpgChoice | undefined, value: number, from: 0 | 1, onCount: (count: number) => void, label: string) => (
    <select className={value ? undefined : 'none'} value={choice ? value : ''} disabled={!choice} onChange={event => onCount(Number(event.target.value))} aria-label={label}>
      {!choice && <option value="">pcs</option>}
      {(from ? COUNTS : [0, ...COUNTS]).map(count => (
        <option key={count} value={count}>
          {pieces(count)}
        </option>
      ))}
    </select>
  )

  const accessoryLines = accessories.map(({ product, choices, chosen: size, count }) => {
    const name = text(product.name)
    return {
      key: product.id,
      cells: (
        <>
          <div className="lpg-fixed">
            <strong>{name}</strong>
            {choices.length > 1 ? (
              <select value={size.key} onChange={event => setAccessory(product.id, { choice: event.target.value })} aria-label={`${name}, ${t('সাইজ', 'size')}`}>
                {choices.map(choice => (
                  <option key={choice.key} value={choice.key}>
                    {[choice.variety ?? name, `৳${choice.unitPrice}`].join(' · ')}
                  </option>
                ))}
              </select>
            ) : (
              size.variety && <span>{size.variety}</span>
            )}
          </div>
          {countBox(size, count, 0, value => setAccessory(product.id, { count: value }), `${name}, ${t('সংখ্যা', 'quantity')}`)}
          {price(size, count)}
        </>
      ),
    }
  })
  const cylinderName = text(NEW_CYLINDER_LABEL)
  const cylinderLine = {
    key: 'new-cylinder',
    cells: (
      <>
        <div className="lpg-fixed">
          <strong>{cylinderName}</strong>
          <LpgSearch
            options={cylinders}
            chosen={cylinder}
            onChoose={choice => onCylinderRow(choice ? { choice: choice.key, count: cylinderRow.count || 1 } : EMPTY_CYLINDER)}
            label={`${cylinderName}, ${placeholder}`}
            placeholder={placeholder}
          />
        </div>
        {countBox(cylinder, cylinderRow.count, 0, count => onCylinderRow({ ...cylinderRow, count }), `${cylinderName}, ${t('সংখ্যা', 'quantity')}`)}
        {cylinder ? price(cylinder, cylinderRow.count) : blank}
      </>
    ),
  }
  // The sketch's order: রেগুলেটর, নতুন সিলিন্ডার, পাইপ.
  const fixed = [...accessoryLines.slice(0, 1), ...(cylinders.length ? [cylinderLine] : []), ...accessoryLines.slice(1)]

  return (
    <div className="line-table lpg-table">
      <div className="line-head" aria-hidden="true">
        <span />
        <span>{chooseLabel}</span>
        <span>{t('সংখ্যা', 'Quantity')}</span>
        <span>{t('গ্যাসের মূল্য', 'Price')}</span>
      </div>
      {rows.map((row, index) => {
        const option = chosen(row)
        return (
          <div className="line-row" key={index}>
            <span className="line-no">{rowNumber(index)}</span>
            <LpgSearch
              options={gas}
              chosen={option}
              taken={choice => rows.some((other, i) => i !== index && other.choice === choice.key)}
              onChoose={choice => setGas(index, choice ? { choice: choice.key } : { choice: '', count: 1 })}
              label={`${chooseLabel} ${rowNumber(index)}`}
              placeholder={placeholder}
            />
            {countBox(option, row.count, 1, count => setGas(index, { count }), `${t('সংখ্যা', 'Quantity')} ${rowNumber(index)}`)}
            {option ? price(option, row.count) : blank}
          </div>
        )
      })}
      {gas.length > rows.length && (
        <button type="button" className="add-row" disabled={!canAdd} title={canAdd ? undefined : t('আগে শেষ সারিটি পূরণ করুন', 'Fill the last row first')} onClick={() => onGasRows([...rows, { choice: '', count: 1 }])}>
          <Plus size={15} />
          {t('আরো এড করুন', 'Add more')}
        </button>
      )}
      {fixed.map(({ key, cells }, index) => (
        <div className="line-row" key={key}>
          <span className="line-no">{rowNumber(rows.length + index)}</span>
          {cells}
        </div>
      ))}
    </div>
  )
}
