import { type AdminCustomerDto, type AdminDto, type CustomerDto, type CustomerLocationInput, toGeoPoint } from '@/shared'

import type { User } from '../generated/prisma/client'
import { type AdminWithRole, permissionsOf, toRoleRef } from '../roles/role.mapper'

/** The customer's location as the User columns hold it (signup and PUT /me/location); no pin clears both. */
export const locationColumns = (input: CustomerLocationInput) => ({
  location: input.address,
  locationDetails: input.details ?? '',
  locationLat: input.lat ?? null,
  locationLng: input.lng ?? null,
})

export const LOCATION_FIELDS = ['location', 'locationDetails', 'locationLat', 'locationLng'] as const

/** The name a deleted account keeps (staff still see it on its past orders). */
export const DELETED_CUSTOMER_NAME = 'Deleted customer'

export const toCustomerDto = (user: User): CustomerDto => {
  const pin = toGeoPoint(user.locationLat, user.locationLng)
  return {
    id: user.id,
    name: user.name,
    mobile: user.mobile,
    location: user.location ? { address: user.location, details: user.locationDetails, lat: pin?.lat ?? null, lng: pin?.lng ?? null } : null,
    points: user.points,
    lang: user.lang,
    createdAt: user.createdAt.toISOString(),
  }
}

export const toAdminCustomerDto = (user: User & { _count: { orders: number }; orders: { createdAt: Date }[] }): AdminCustomerDto => ({
  ...toCustomerDto(user),
  isBlocked: user.isBlocked,
  deleted: user.deletedAt !== null,
  orderCount: user._count.orders,
  lastOrderAt: user.orders[0]?.createdAt.toISOString() ?? null,
})

export const toAdminDto = (admin: AdminWithRole): AdminDto => ({
  id: admin.id,
  name: admin.name,
  mobile: admin.mobile,
  role: toRoleRef(admin.role),
  permissions: permissionsOf(admin.role),
  isActive: admin.isActive,
  createdAt: admin.createdAt.toISOString(),
})
