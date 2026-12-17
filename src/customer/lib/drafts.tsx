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

const PENDING_BAZAR_ITEMS = 'bazar:pending'
/** The bazar form's draft (useDraft('bazar') in features/bazar.tsx); only its rows matter here. */
const BAZAR_DRAFT = 'bazar'

const asItem = (item: string | BazarItem): BazarItem => (typeof item === 'string' ? { name: item } : item)

/** Queues an item (a Home category, search or product) for the bazar form, which adds it as a row when it opens. */
export function useAddToBazar(): (item: string | BazarItem) => void {
  const store = useContext(DraftsContext)
  return item => store?.set(PENDING_BAZAR_ITEMS, [...((store.get(PENDING_BAZAR_ITEMS) as BazarItem[] | undefined) ?? []), asItem(item)])
}

/** Hands the queued bazar items over once and empties the queue. */
export function useTakeBazarItems(): () => BazarItem[] {
  const store = useContext(DraftsContext)
  return () => {
    const items = (store?.get(PENDING_BAZAR_ITEMS) as BazarItem[] | undefined) ?? []
    store?.delete(PENDING_BAZAR_ITEMS)
    return items
  }
}

/**
 * The bazar list as a category page sees it: the items on it, queued for the form or already in its
 * draft, adding or removing one, and the variety of one on it. The form is not open meanwhile, so the
 * store holds the one copy.
 */
export function useBazarPicks() {
  const store = useContext(DraftsContext)
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const queued = () => (store?.get(PENDING_BAZAR_ITEMS) as BazarItem[] | undefined) ?? []
  const draft = () => store?.get(BAZAR_DRAFT) as { rows: Record<string, string>[] } | undefined
  const names = new Set([...queued(), ...(draft()?.rows ?? [])].map(row => row.name?.trim()).filter((name): name is string => !!name))
  const named = (name: string) => (row: { name?: string | undefined }) => row.name?.trim() === name.trim()
  return {
    /** How many items the list has. */
    count: names.size,
    has: (name: string) => names.has(name.trim()),
    add: (item: BazarItem) => {
      store?.set(PENDING_BAZAR_ITEMS, [...queued(), item])
      refresh()
    },
    remove: (name: string) => {
      const same = named(name)
      store?.set(PENDING_BAZAR_ITEMS, queued().filter(item => !same(item)))
      const current = draft()
      if (current) store?.set(BAZAR_DRAFT, { ...current, rows: current.rows.filter(row => !same(row)) })
      refresh()
    },
    /** The variety of the list's row with this name ('' for none); undefined when it isn't on the list. */
    variety: (name: string): string | undefined => {
      const row = [...(draft()?.rows ?? []), ...queued()].find(named(name))
      return row ? (row.variety ?? '') : undefined
    },
    /** Changes the variety of the list's rows with this name (a category card's choice), never adding one. */
    setVariety: (name: string, variety: string) => {
      const same = named(name)
      store?.set(PENDING_BAZAR_ITEMS, queued().map(item => (same(item) ? { ...item, variety } : item)))
      const current = draft()
      if (current) store?.set(BAZAR_DRAFT, { ...current, rows: current.rows.map(row => (same(row) ? { ...row, variety } : row)) })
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
