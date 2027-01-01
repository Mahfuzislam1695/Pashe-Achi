'use client'

import { BAZAR_TYPE_LABELS, listKg, MIN_WHOLESALE_KG, orderServiceLabel, parseQuantity } from '@/shared'
import { Check, ChevronRight, type LucideIcon, ShoppingBasket, Warehouse, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useLang } from '@/customer/lib/i18n'
import { usePaths } from '@/customer/lib/paths'
import { useModal } from '@/customer/lib/use-modal'

// কাঁচা বাজার's two ways to buy (owner's request). পাইকারি (wholesale) needs 10 kg in all and shows no
// prices, since the products' prices are retail ones; খুচরা (retail) is the form as it always was. They
// are apart: every product is sold খুচরা and only the ones staff choose পাইকারি, and each has its own
// list. The menu's কাঁচা বাজার asks which one each time, Home has a section for each, and the form has the
// same choice in large letters.

type BazarType = {
  /** The list is a পাইকারি one. False until the customer chooses. */
  wholesale: boolean
  /** Whether they have chosen since signing in. */
  chosen: boolean
  choose: (wholesale: boolean) => void
  /** Opens the pop-up; the choice then opens the bazar form. */
  ask: () => void
}

const BazarTypeContext = createContext<BazarType>({ wholesale: false, chosen: false, choose: () => {}, ask: () => {} })
export const useBazarType = () => useContext(BazarTypeContext)

/** Keeps the choice for the signed-in session (like the drafts) and shows the pop-up over any screen. */
export function BazarTypeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const form = usePaths().service('bazar')
  const [type, setType] = useState<boolean | null>(null)
  const [asking, setAsking] = useState(false)
  const value = useMemo(() => ({ wholesale: type === true, chosen: type !== null, choose: setType, ask: () => setAsking(true) }), [type])

  const enter = (wholesale: boolean) => {
    setType(wholesale)
    setAsking(false)
    if (pathname !== form) router.push(form)
    window.scrollTo({ top: 0 })
  }
  // Closed without a choice: the screen behind stays as it was. On the form that means খুচরা.
  const close = () => {
    setAsking(false)
    if (pathname === form) setType(current => current ?? false)
  }

  return (
    <BazarTypeContext.Provider value={value}>
      {children}
      {asking && <BazarTypeDialog current={type} onChoose={enter} onClose={close} />}
    </BazarTypeContext.Provider>
  )
}

/** The two, পাইকারি first, each with its icon and what it means: the pop-up's choices and Home's sections. */
export function useBazarTypeOptions(): { wholesale: boolean; icon: LucideIcon; hint: string }[] {
  const { t, digits } = useLang()
  return [
    { wholesale: true, icon: Warehouse, hint: t(`সর্বনিম্ন ${digits(MIN_WHOLESALE_KG)} কেজি, দাম আমরা জানাব`, `At least ${MIN_WHOLESALE_KG} kg, we send you the price`) },
    { wholesale: false, icon: ShoppingBasket, hint: t('যতটুকু দরকার, ততটুকুই', 'As little as you need') },
  ]
}

function BazarTypeDialog({ current, onChoose, onClose }: { current: boolean | null; onChoose: (wholesale: boolean) => void; onClose: () => void }) {
  const { t, text } = useLang()
  const options = useBazarTypeOptions()
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  useModal(dialogRef, onClose)

  return createPortal(
    <div
      className="sheet-layer mode-web bazar-type-layer svc-bazar"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={dialogRef}>
        <header className="sheet-head">
          <h2 id={titleId}>{t('কীভাবে কিনতে চান?', 'How do you want to buy?')}</h2>
          <button type="button" className="sheet-close" aria-label={t('বন্ধ করুন', 'Close')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="bazar-type-choices">
          {options.map(({ wholesale, icon: Icon, hint }) => {
            const selected = current === wholesale
            return (
              <button key={String(wholesale)} type="button" className={selected ? 'selected' : undefined} aria-current={selected || undefined} onClick={() => onChoose(wholesale)}>
                <span className="bazar-type-icon">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span>
                  <strong>{text(orderServiceLabel({ service: 'bazar', wholesale }))}</strong>
                  <small>{hint}</small>
                </span>
                {selected ? <Check size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** পাইকারি / খুচরা in large letters in the middle of the form, under the banner (owner's markup). */
export function BazarTypeSwitch({ onChange }: { onChange?: () => void }) {
  const { t, text, digits } = useLang()
  const { wholesale, chosen, choose } = useBazarType()
  const name = useId()
  return (
    <fieldset className="bazar-type" aria-label={t('পাইকারি না খুচরা', 'Wholesale or retail')}>
      <div className="bazar-type-switch">
        {([true, false] as const).map(value => {
          const selected = chosen && wholesale === value
          return (
            <label key={String(value)} className={selected ? 'selected' : undefined}>
              <input
                type="radio"
                name={name}
                checked={selected}
                onChange={() => {
                  choose(value)
                  onChange?.()
                }}
              />
              {text(BAZAR_TYPE_LABELS[value ? 'wholesale' : 'retail'])}
            </label>
          )
        })}
      </div>
      {wholesale && <p>{t(`সর্বনিম্ন ${digits(MIN_WHOLESALE_KG)} কেজি, পুরো লিস্ট মিলে`, `At least ${MIN_WHOLESALE_KG} kg, the whole list together`)}</p>}
    </fieldset>
  )
}

/** Under a পাইকারি list: what it weighs so far and how much is still missing. */
export function WholesaleWeight({ rows }: { rows: readonly { quantity?: string }[] }) {
  const { t, digits } = useLang()
  const kg = listKg(rows)
  const missing = Math.round((MIN_WHOLESALE_KG - kg) * 1000) / 1000
  // An amount that has no weight ("10", "2 হালি"): say why the total didn't move.
  const uncounted = rows.some(row => row.quantity?.trim() && parseQuantity(row.quantity)?.unit?.kind !== 'mass')
  return (
    <div className={`wholesale-weight ${missing > 0 ? '' : 'enough'}`} role="status">
      <p>
        {missing > 0 ? null : <Check size={15} aria-hidden="true" />}
        <strong>{t(`মোট ${digits(kg)} কেজি`, `${kg} kg in all`)}</strong>
        {missing > 0 && t(` · আরো ${digits(missing)} কেজি লাগবে`, ` · ${missing} kg more needed`)}
      </p>
      {missing > 0 && uncounted && <small>{t('শুধু কেজিতে লেখা পরিমাণ গোনা হয়, যেমন 10 কেজি।', 'Only amounts written in kg are counted, like 10 kg.')}</small>}
    </div>
  )
}
