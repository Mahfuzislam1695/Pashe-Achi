import type {
  AuthResponse,
  CatalogDto,
  CategoryProductsDto,
  ChangePasswordInput,
  ClaimReferralInput,
  ConfirmOrderInput,
  CreateBazarOrderInput,
  CreateLpgOrderInput,
  CreateMedicineOrderInput,
  CreateParcelOrderInput,
  CreateShiftingOrderInput,
  CustomerDto,
  CustomerLocationInput,
  HomeContentDto,
  ListMyOrdersQuery,
  ListService,
  ListNotificationsQuery,
  LoginInput,
  LpgProductsDto,
  NotificationDto,
  OfferDto,
  OrderDetail,
  OrderSummary,
  Paginated,
  ProductDto,
  PushKeyDto,
  PushSubscriptionInput,
  ReferralCheckDto,
  ReferralFriendDto,
  ReferralSummaryDto,
  SignupInput,
  UnreadCountDto,
  UpdateProfileInput,
  UploadDto,
} from '@/shared'

import { createHttpClient, type HttpClient, type HttpClientOptions } from './http'

/** Every endpoint the customer app (and later the Flutter app) uses. */
export function createCustomerApi(options: Omit<HttpClientOptions, 'audience'>) {
  const http: HttpClient = createHttpClient({ ...options, audience: 'customer' })
  return {
    http,
    auth: {
      signup: (body: SignupInput) => http.post<AuthResponse<CustomerDto>>('/auth/signup', body),
      login: (body: LoginInput) => http.post<AuthResponse<CustomerDto>>('/auth/login', body),
      logout: () => http.post<void>('/auth/logout', {}),
      me: () => http.get<CustomerDto>('/auth/me'),
    },
    me: {
      update: (body: UpdateProfileInput) => http.patch<CustomerDto>('/me', body),
      changePassword: (body: ChangePasswordInput) => http.post<void>('/me/password', body),
      /** আমার লোকেশন: the one location. Replaces the old one. */
      setLocation: (body: CustomerLocationInput) => http.put<CustomerDto>('/me/location', body),
      /** Deletes the account (refused with account.active_orders while an order is running) and ends every session. */
      delete: () => http.request<void>('DELETE', '/me'),
    },
    catalog: {
      get: () => http.get<CatalogDto>('/catalog'),
    },
    products: {
      /** What the bazar or medicine item box suggests for what the customer typed (up to 8, best first); with `wholesale`, only what is also sold পাইকারি. */
      search: (service: ListService, q: string, wholesale = false, signal?: AbortSignal) => http.get<ProductDto[]>('/products', { service, q, ...(wholesale ? { wholesale } : {}) }, signal),
      /** A Home category's page: the tile and its active bazar products, or with `wholesale` those also sold পাইকারি (404 once the tile is gone or off). */
      category: (categoryId: string, wholesale = false) => http.get<CategoryProductsDto>(`/products/categories/${encodeURIComponent(categoryId)}`, wholesale ? { wholesale } : undefined),
      /** What the LPG form sells, with exact prices: gas refills, then accessories. */
      lpg: () => http.get<LpgProductsDto>('/products/lpg'),
    },
    orders: {
      createBazar: (body: CreateBazarOrderInput) => http.post<OrderDetail>('/orders/bazar', body),
      createShifting: (body: CreateShiftingOrderInput) => http.post<OrderDetail>('/orders/shifting', body),
      createMedicine: (body: CreateMedicineOrderInput) => http.post<OrderDetail>('/orders/medicine', body),
      createParcel: (body: CreateParcelOrderInput) => http.post<OrderDetail>('/orders/parcel', body),
      /** `total` is the bill the customer saw; lpg.price_changed (409) when it is no longer right. */
      createLpg: (body: CreateLpgOrderInput) => http.post<OrderDetail>('/orders/lpg', body),
      list: (query: Partial<ListMyOrdersQuery> = {}) => http.get<Paginated<OrderSummary>>('/orders', query),
      get: (id: string) => http.get<OrderDetail>(`/orders/${encodeURIComponent(id)}`),
      cancel: (id: string) => http.post<OrderDetail>(`/orders/${encodeURIComponent(id)}/cancel`),
      /** Accept the staff's prices; `total` is the total the customer saw. */
      confirm: (id: string, body: ConfirmOrderInput) => http.post<OrderDetail>(`/orders/${encodeURIComponent(id)}/confirm`, body),
    },
    uploads: {
      prescription: (file: File) => {
        const form = new FormData()
        form.append('file', file)
        return http.request<UploadDto>('POST', '/uploads/prescription', { body: form })
      },
      url: (id: string) => http.url(`/uploads/${encodeURIComponent(id)}`),
    },
    home: {
      /** What the home page shows, as staff set it on /admin/home. Public. */
      content: () => http.get<HomeContentDto>('/home'),
    },
    offers: {
      /** আজকের অফার running today. Public: works signed out too (the landing page). */
      list: () => http.get<OfferDto[]>('/offers'),
    },
    referrals: {
      /** Whose code it is (first name only), for the sign-up form. Public. */
      check: (code: string) => http.get<ReferralCheckDto>('/referrals/check', { code }),
      /** The customer's code, progress and free deliveries. */
      summary: () => http.get<ReferralSummaryDto>('/referrals/me'),
      friends: (query: { cursor?: string; limit?: number } = {}) => http.get<Paginated<ReferralFriendDto>>('/referrals/me/friends', query),
      /** A friend's code after signing up, before the first order. */
      claim: (body: ClaimReferralInput) => http.post<ReferralSummaryDto>('/referrals/claim', body),
    },
    notifications: {
      list: (query: Partial<ListNotificationsQuery> = {}) => http.get<Paginated<NotificationDto>>('/notifications', query),
      unreadCount: () => http.get<UnreadCountDto>('/notifications/unread-count'),
      markRead: (id: string) => http.patch<NotificationDto>(`/notifications/${encodeURIComponent(id)}/read`),
      markAllRead: () => http.post<UnreadCountDto>('/notifications/read-all'),
      /** Phone and desktop notifications (Web Push) for this browser. */
      push: {
        key: () => http.get<PushKeyDto>('/notifications/push'),
        subscribe: (body: PushSubscriptionInput) => http.put<void>('/notifications/push', body),
        remove: (endpoint: string) => http.request<void>('DELETE', '/notifications/push', { body: { endpoint } }),
      },
    },
  }
}

export type CustomerApi = ReturnType<typeof createCustomerApi>
