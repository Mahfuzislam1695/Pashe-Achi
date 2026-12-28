'use client'

import { lpgLinePrice, lpgSize, type LpgProductsDto, MAX_LPG_COUNT, type ProductDto } from '@/shared'
import { Plus } from 'lucide-react'

import { useLang } from '@/customer/lib/i18n'

/** A gas row: one choice of the dropdown (`choiceKey`; '' before anything is chosen) and how many. */
export type GasRow = { choice: string; count: number }
/** The accessory rows' input by product id: the size chosen (null is the first one) and how many (0: not needed). */
export type AccessoryRows = Record<string, { choice: string | null; count: number }>
/** One thing LPG sells: a product in one size, at its exact price. */
export type LpgChoice = { key: string; productId: string; variety: string | null; label: string; unitPrice: number }
/** A line of the order: what is chosen and how many. */
export type LpgPick = { choice: LpgChoice; count: number }

/** The sketch's first two gas rows. */
export const EMPTY_GAS: GasRow[] = [
  { choice: '', count: 1 },
  { choice: '', count: 1 },
]
const COUNTS = Array.from({ length: MAX_LPG_COUNT }, (_, index) => index + 1)

const choiceKey = (productId: string, variety: string | null) => `${productId}|${variety ?? ''}`

/** A product's sizes as choices, worded as on the owner's sketch: "আই গ্যাস = 12 kg". */
const choicesOf = (product: ProductDto, name: string): LpgChoice[] =>
  product.variants.flatMap(variant => {
    const size = lpgSize(product.variants, variant.variety)
    return size ? [{ key: choiceKey(product.id, size.variety), productId: product.id, variety: size.variety, label: size.variety ? `${name} = ${size.variety}` : name, unitPrice: size.price }] : []
  })

/** What the form sells now, and the lines the customer chose from it, at today's prices. A choice staff took away counts as nothing. */
export function useLpgChoices(products: LpgProductsDto | undefined, gasRows: GasRow[], accessoryRows: AccessoryRows) {
  const { text } = useLang()
  const gas = (products?.gas ?? []).flatMap(product => choicesOf(product, text(product.name)))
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
    ...accessories.flatMap(({ chosen, count }) => (count > 0 ? [{ choice: chosen, count }] : [])),
  ]
  return { gas, accessories, rows, picks }
}

/**
 * The LPG order as the owner sketched it: LPG নির্বাচন করুন · সংখ্যা · গ্যাসের মূল্য, numbered in one
 * list. First the gas rows (a brand and size from the dropdown, each at most once; "add more" for the
 * next), then one fixed row per accessory. Prices are the products' own and are never typed: a row
 * shows its price for the count, or the price of one while the count is 0.
 */
export function LpgTable({
  gas,
  accessories,
  rows,
  accessoryRows,
  onGasRows,
  onAccessoryRows,
}: Pick<ReturnType<typeof useLpgChoices>, 'gas' | 'accessories' | 'rows'> & {
  accessoryRows: AccessoryRows
  onGasRows: (rows: GasRow[]) => void
  onAccessoryRows: (rows: AccessoryRows) => void
}) {
  const { t, rowNumber } = useLang()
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

  return (
    <div className="line-table lpg-table">
      <div className="line-head" aria-hidden="true">
        <span />
        <span>{t('LPG নির্বাচন করুন', 'Choose LPG')}</span>
        <span>{t('সংখ্যা', 'Quantity')}</span>
        <span>{t('গ্যাসের মূল্য', 'Price')}</span>
      </div>
      {rows.map((row, index) => {
        const option = chosen(row)
        return (
          <div className="line-row" key={index}>
            <span className="line-no">{rowNumber(index)}</span>
            <select value={option?.key ?? ''} onChange={event => setGas(index, { choice: event.target.value })} aria-label={`${t('LPG নির্বাচন করুন', 'Choose LPG')} ${rowNumber(index)}`}>
              <option value="">{t('গ্যাস বাছুন', 'Choose a gas')}</option>
              {gas.map(choice => (
                // One row per gas: the count is there for more of the same.
                <option key={choice.key} value={choice.key} disabled={rows.some((other, i) => i !== index && other.choice === choice.key)}>
                  {choice.label}
                </option>
              ))}
            </select>
            <select
              value={option ? row.count : ''}
              disabled={!option}
              onChange={event => setGas(index, { count: Number(event.target.value) })}
              aria-label={`${t('সংখ্যা', 'Quantity')} ${rowNumber(index)}`}
            >
              {!option && <option value="">pcs</option>}
              {COUNTS.map(count => (
                <option key={count} value={count}>
                  {pieces(count)}
                </option>
              ))}
            </select>
            {option ? price(option, row.count) : <span className="lpg-price blank">৳</span>}
          </div>
        )
      })}
      {gas.length > rows.length && (
        <button type="button" className="add-row" disabled={!canAdd} title={canAdd ? undefined : t('আগে শেষ সারিটি পূরণ করুন', 'Fill the last row first')} onClick={() => onGasRows([...rows, { choice: '', count: 1 }])}>
          <Plus size={15} />
          {t('আরো এড করুন', 'Add more')}
        </button>
      )}
      {accessories.map(({ product, choices, chosen: size, count }, index) => {
        const number = rowNumber(rows.length + index)
        return (
          <div className="line-row" key={product.id}>
            <span className="line-no">{number}</span>
            {choices.length > 1 ? (
              <select value={size.key} onChange={event => setAccessory(product.id, { choice: event.target.value })} aria-label={`${t('সাইজ', 'Size')} ${number}`}>
                {choices.map(choice => (
                  <option key={choice.key} value={choice.key}>
                    {choice.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="lpg-name">{size.label}</span>
            )}
            <select
              className={count ? undefined : 'none'}
              value={count}
              onChange={event => setAccessory(product.id, { count: Number(event.target.value) })}
              aria-label={`${size.label}, ${t('সংখ্যা', 'quantity')}`}
            >
              {[0, ...COUNTS].map(value => (
                <option key={value} value={value}>
                  {pieces(value)}
                </option>
              ))}
            </select>
            {price(size, count)}
          </div>
        )
      })}
    </div>
  )
}
