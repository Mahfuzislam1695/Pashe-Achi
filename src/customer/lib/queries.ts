'use client'

import { isApiError } from '@/api-client'
import type { CatalogDto, CustomerDto, CustomerLocationInput, FreeDeliveryService, ListService, MessageCode, OrderDetail } from '@/shared'
import { freeDeliveryDiscount, isReferralCode, normalizeReferralCode, pickIssueCode } from '@/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'

import { api } from './api'
import { usePaths } from './paths'

export const queryKeys = {
  me: ['me'] as const,
  catalog: ['catalog'] as const,
  home: ['home'] as const,
  offers: ['offers'] as const,
  orders: ['orders'] as const,
  orderList: ['orders', 'list'] as const,
  order: (id: string) => ['orders', 'detail', id] as const,
  notifications: ['notifications'] as const,
  notificationList: ['notifications', 'list'] as const,
  unread: ['notifications', 'unread'] as const,
  products: (service: ListService, q: string, wholesale: boolean) => ['products', service, q, wholesale] as const,
  category: (id: string, wholesale: boolean) => ['products', 'category', id, wholesale] as const,
  lpgProducts: ['products', 'lpg-form'] as const,
  referral: ['referral'] as const,
  referralSummary: ['referral', 'summary'] as const,
  referralFriends: ['referral', 'friends'] as const,
  referralCheck: (code: string) => ['referral-check', code] as const,
}

const FIVE_MINUTES = 5 * 60 * 1000

export const useMe = () => useQuery({ queryKey: queryKeys.me, queryFn: api.auth.me, staleTime: FIVE_MINUTES })

export const useCatalog = () => useQuery({ queryKey: queryKeys.catalog, queryFn: api.catalog.get, staleTime: FIVE_MINUTES })

/** আজকের অফার running today. Public, so the landing page uses it signed out too. */
export const useOffers = () => useQuery({ queryKey: queryKeys.offers, queryFn: api.offers.list, staleTime: FIVE_MINUTES })

/** What the home page shows, as staff set it on /admin/home. */
export const useHomeContent = () => useQuery({ queryKey: queryKeys.home, queryFn: api.home.content, staleTime: FIVE_MINUTES })

/**
 * The products the bazar or medicine item box suggests for `q` (already debounced; empty asks for
 * nothing); for a পাইকারি list (`wholesale`), only what is also sold so. While the next answer loads,
 * the last one stays on screen, unless it was for the other kind of list.
 */
export const useProductSuggestions = (service: ListService, q: string, wholesale = false) =>
  useQuery({
    queryKey: queryKeys.products(service, q, wholesale),
    queryFn: ({ signal }) => api.products.search(service, q, wholesale, signal),
    enabled: q.length > 0,
    staleTime: FIVE_MINUTES,
    placeholderData: (previous, query) => (query?.queryKey[3] === wholesale ? previous : undefined),
  })

/** A Home category's page: the tile and its products to add to the bazar list (`wholesale`: those also sold পাইকারি). */
export const useCategoryProducts = (id: string, wholesale: boolean) =>
  useQuery({ queryKey: queryKeys.category(id, wholesale), queryFn: () => api.products.category(id, wholesale), staleTime: FIVE_MINUTES, retry: (count, error) => !(isApiError(error) && error.status === 404) && count < 2 })

/** What the LPG form sells, with its exact prices. Read again on every visit: an order is only taken at today's prices. */
export const useLpgProducts = () => useQuery({ queryKey: queryKeys.lpgProducts, queryFn: api.products.lpg, staleTime: 0 })

/** Refer & share: the customer's code, progress and free deliveries. */
export const useReferral = () => useQuery({ queryKey: queryKeys.referralSummary, queryFn: api.referrals.summary, staleTime: FIVE_MINUTES })

export const useReferralFriends = () =>
  useInfiniteQuery({
    queryKey: queryKeys.referralFriends,
    queryFn: ({ pageParam }) => api.referrals.friends({ cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: page => page.nextCursor ?? undefined,
  })

/** Whose code the sign-up form holds; asked only for a whole code. */
export function useReferralCheck(typed: string) {
  const code = normalizeReferralCode(typed)
  return useQuery({ queryKey: queryKeys.referralCheck(code), queryFn: () => api.referrals.check(code), enabled: isReferralCode(code), staleTime: FIVE_MINUTES, retry: false })
}

/**
 * What the customer's next free delivery takes off this order's delivery charge (0 without one). The API
 * uses it by itself; the form shows it, and says so with `freeDelivery`, so nobody is charged a bill
 * they didn't see. `refreshing` while the balance is read again after a refused order.
 */
export function useFreeDelivery(service: FreeDeliveryService, fee: number): { discount: number; refreshing: boolean } {
  const { data, isFetching } = useReferral()
  return { discount: data && data.freeDeliveries.available > 0 ? freeDeliveryDiscount(fee, service, data.program) : 0, refreshing: isFetching }
}

/**
 * The signed-in customer and the catalog. Only call this below the (main) layout, which renders
 * nothing until both have loaded.
 */
export function useSession(): { user: CustomerDto; catalog: CatalogDto } {
  const { data: user } = useMe()
  const { data: catalog } = useCatalog()
  if (!user || !catalog) throw new Error('useSession() used outside the signed-in layout')
  return { user, catalog }
}

/** Saves the customer's one location (আমার লোকেশন) and updates the signed-in customer. Profile and Home use it. */
export function useSaveMyLocation() {
  const queryClient = useQueryClient()
  return async (value: CustomerLocationInput) => {
    const updated = await api.me.setLocation(value)
    queryClient.setQueryData(queryKeys.me, updated)
    return updated
  }
}

export const useOrders = () =>
  useInfiniteQuery({
    queryKey: queryKeys.orderList,
    queryFn: ({ pageParam }) => api.orders.list({ cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: page => page.nextCursor ?? undefined,
  })

export const useOrder = (id: string) => useQuery({ queryKey: queryKeys.order(id), queryFn: () => api.orders.get(id) })

export const useNotifications = () =>
  useInfiniteQuery({
    queryKey: queryKeys.notificationList,
    queryFn: ({ pageParam }) => api.notifications.list({ cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: page => page.nextCursor ?? undefined,
  })

export const useUnreadCount = () => useQuery({ queryKey: queryKeys.unread, queryFn: api.notifications.unreadCount })

/** Places an order, refreshes the history and opens it (the original screens switched to Order history). */
export function usePlaceOrder<TInput>(send: (input: TInput) => Promise<OrderDetail>) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const paths = usePaths()
  return useMutation({
    mutationFn: send,
    onSuccess: async () => {
      // The order may have used a free delivery.
      void queryClient.invalidateQueries({ queryKey: queryKeys.referral })
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders })
      router.push(paths.orders)
    },
    // A delivery type or vehicle staff just switched off, an LPG price they changed, or a free delivery that is gone: the form shows what is offered now.
    onError: error => {
      if (!isApiError(error)) return
      if (['delivery.unavailable', 'vehicle.unavailable', 'lpg.price_changed'].includes(error.code)) void queryClient.invalidateQueries({ queryKey: queryKeys.catalog })
      if (error.code === 'lpg.price_changed' || error.code === 'free_delivery.unavailable') void queryClient.invalidateQueries({ queryKey: queryKeys.referral })
      if (error.code === 'lpg.price_changed' || error.code === 'lpg.unavailable') void queryClient.invalidateQueries({ queryKey: queryKeys.lpgProducts })
    },
  })
}

/** The message code to show for a failed request: the form's own wording when the API reports field issues. */
export function errorCode(error: unknown, priority: readonly MessageCode[] = []): MessageCode {
  if (!isApiError(error)) return 'server'
  return error.issueCodes.length ? pickIssueCode(error.issueCodes, priority) : error.code
}
