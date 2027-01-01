'use client'

import type { ProductDto } from '@/shared'
import { createContext, type Dispatch, type SetStateAction, useContext, useEffect, useReducer, useState } from 'react'

import { productRowKeys } from './product-rows'

const DraftsContext = createContext<Map<string, unknown> | null>(null)

/**
 * Holds unfinished form input for the signed-in session. It lives in the (main) layout, which
 * stays mounted while the customer switches between services, so a half-filled bazar list is
 * still there after a look at the medicine screen.
 */
export function DraftsProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => new Map<string, unknown>())
  return <DraftsContext.Provider value={store}>{children}</DraftsContext.Provider>
}

/**
 * A bazar list row from outside the form: an item and, from a product, its usual quantity and first
 * variety, plus what its price needs (lib/product-rows.ts: the দর box shows it, and the order line
 * starts from it).
 */
export type BazarItem = { name: string; quantity?: string; variety?: string; productId?: string; unit?: string; variants?: string }

/**
 * The row a product becomes on the bazar list, named in the page's language: with `variety`, the one
 * the customer chose (a category card, a suggestion line; '' for the plain row), else the first.
 */
export function productItem(product: ProductDto, name: string, variety?: string): BazarItem {
  const chosen = variety ?? product.variety ?? ''
  return {
    name,
    ...productRowKeys(product),
    ...(product.quantity ? { quantity: product.quantity } : {}),
    ...(chosen ? { variety: chosen } : {}),
  }
}

/** The bazar has two lists (owner's request): what is on the পাইকারি one never shows on the খুচরা one. */
export type BazarLists = Record<'wholesale' | 'retail', Record<string, string>[]>
export const bazarListKey = (wholesale: boolean): keyof BazarLists => (wholesale ? 'wholesale' : 'retail')

/** An item waiting for the form, and its list; null when it was added before the customer chose one. */
type QueuedItem = { wholesale: boolean | null; item: BazarItem }
const PENDING_BAZAR_ITEMS = 'bazar:pending'
/** The bazar form's draft (useDraft('bazar') in features/bazar.tsx); only its lists matter here. */
const BAZAR_DRAFT = 'bazar'

const asItem = (item: string | BazarItem): BazarItem => (typeof item === 'string' ? { name: item } : item)
const queueOf = (store: Map<string, unknown> | null) => (store?.get(PENDING_BAZAR_ITEMS) as QueuedItem[] | undefined) ?? []

/**
 * Queues an item (a Home category, search or product) for the bazar form, which adds it as a row of its
 * list when it opens. With `wholesale` null it goes on the list the customer then chooses.
 */
export function useAddToBazar(): (item: string | BazarItem, wholesale: boolean | null) => void {
  const store = useContext(DraftsContext)
  return (item, wholesale) => store?.set(PENDING_BAZAR_ITEMS, [...queueOf(store), { wholesale, item: asItem(item) }])
}

/** Hands over, once, the items queued for this list and those queued before a list was chosen. */
export function useTakeBazarItems(): (wholesale: boolean) => BazarItem[] {
  const store = useContext(DraftsContext)
  return wholesale => {
    const queue = queueOf(store)
    store?.set(PENDING_BAZAR_ITEMS, queue.filter(row => row.wholesale === !wholesale))
    return queue.filter(row => row.wholesale !== !wholesale).map(row => row.item)
  }
}

/**
 * One of the two bazar lists as a category page sees it: the items on it, queued for the form or already
 * in its draft, adding or removing one, and the variety of one on it. The form is not open meanwhile, so
 * the store holds the one copy.
 */
export function useBazarPicks(wholesale: boolean) {
  const store = useContext(DraftsContext)
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const key = bazarListKey(wholesale)
  const queued = () => queueOf(store).filter(row => row.wholesale === wholesale).map(row => row.item)
  const setQueued = (items: BazarItem[]) => store?.set(PENDING_BAZAR_ITEMS, [...queueOf(store).filter(row => row.wholesale !== wholesale), ...items.map((item): QueuedItem => ({ wholesale, item }))])
  const draft = () => store?.get(BAZAR_DRAFT) as { lists: BazarLists } | undefined
  const rows = () => draft()?.lists[key] ?? []
  const setRows = (next: BazarLists['retail']) => {
    const current = draft()
    if (current) store?.set(BAZAR_DRAFT, { ...current, lists: { ...current.lists, [key]: next } })
  }
  const names = new Set([...queued(), ...rows()].map(row => row.name?.trim()).filter((name): name is string => !!name))
  const named = (name: string) => (row: { name?: string | undefined }) => row.name?.trim() === name.trim()
  return {
    /** How many items the list has. */
    count: names.size,
    has: (name: string) => names.has(name.trim()),
    add: (item: BazarItem) => {
      setQueued([...queued(), item])
      refresh()
    },
    remove: (name: string) => {
      const same = named(name)
      setQueued(queued().filter(item => !same(item)))
      setRows(rows().filter(row => !same(row)))
      refresh()
    },
    /** The variety of the list's row with this name ('' for none); undefined when it isn't on the list. */
    variety: (name: string): string | undefined => {
      const row = [...rows(), ...queued()].find(named(name))
      return row ? (row.variety ?? '') : undefined
    },
    /** Changes the variety of the list's rows with this name (a category card's choice), never adding one. */
    setVariety: (name: string, variety: string) => {
      const same = named(name)
      setQueued(queued().map(item => (same(item) ? { ...item, variety } : item)))
      setRows(rows().map(row => (same(row) ? { ...row, variety } : row)))
      refresh()
    },
  }
}

/** Like useState, but the value survives navigating away and back. */
export function useDraft<T>(key: string, initial: () => T): [T, Dispatch<SetStateAction<T>>] {
  const store = useContext(DraftsContext)
  const [value, setValue] = useState<T>(() => (store?.has(key) ? (store.get(key) as T) : initial()))
  useEffect(() => {
    store?.set(key, value)
  }, [store, key, value])
  return [value, setValue]
}
