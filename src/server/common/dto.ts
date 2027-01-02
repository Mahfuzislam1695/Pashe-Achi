import {
  apkUploadSchema,
  backupQuerySchema,
  broadcastSchema,
  categoryProductsQuerySchema,
  checkReferralQuerySchema,
  claimReferralSchema,
  changePasswordSchema,
  confirmOrderSchema,
  createAdminSchema,
  createBazarOrderSchema,
  createLpgOrderSchema,
  createMedicineOrderSchema,
  createParcelOrderSchema,
  createShiftingOrderSchema,
  customerAuthSchema,
  customerLocationSchema,
  dashboardQuerySchema,
  deliveryHoursSchema,
  deliveryOptionSchema,
  deviceRemoveSchema,
  deviceTokenSchema,
  grantFreeDeliverySchema,
  idParamSchema,
  auditStatsQuerySchema,
  customerStatsQuerySchema,
  listAdminNotificationsQuerySchema,
  listAuditQuerySchema,
  listCustomersQuerySchema,
  listMyOrdersQuerySchema,
  listNotificationsQuerySchema,
  homeBannerSchema,
  homeCategorySchema,
  homeOrderSchema,
  homeSectionsSchema,
  homeServiceParamSchema,
  listOffersQuerySchema,
  listProductsQuerySchema,
  listOrdersQuerySchema,
  listReferralFriendsQuerySchema,
  listReferralsQuerySchema,
  listStaffQuerySchema,
  notificationStatsQuerySchema,
  offerStatsQuerySchema,
  orderStatsQuerySchema,
  loginSchema,
  staffLoginSchema,
  offerSchema,
  productSchema,
  productSearchQuerySchema,
  productStatsQuerySchema,
  pricingSchema,
  pushRemoveSchema,
  pushSubscriptionSchema,
  quoteOrderSchema,
  referralProgramSchema,
  referralStatsQuerySchema,
  refreshSchema,
  reverseGeocodeQuerySchema,
  roleSchema,
  shiftingQuoteSchema,
  signupSchema,
  supportSettingsSchema,
  updateAdminSchema,
  updateCustomerSchema,
  updateDeliveryOptionSchema,
  updateHomeBannerSchema,
  updateHomeCategorySchema,
  updateOfferSchema,
  updateOrderStatusSchema,
  updateProductSchema,
  updateRoleSchema,
  updateProfileSchema,
  updateVehicleSchema,
  vehicleSchema,
} from '@/shared'
import { createZodDto } from 'nestjs-zod'

// Request DTOs. The schemas live in @/shared so the web app, admin panel and API
// validate with exactly the same rules; these classes give Nest the types and Swagger docs.

export class IdParamDto extends createZodDto(idParamSchema) {}
export class ApkUploadDto extends createZodDto(apkUploadSchema) {}
export class BackupQueryDto extends createZodDto(backupQuerySchema) {}

export class SignupDto extends createZodDto(signupSchema) {}
export class LoginDto extends createZodDto(loginSchema) {}
export class StaffLoginDto extends createZodDto(staffLoginSchema) {}
export class RefreshDto extends createZodDto(refreshSchema) {}
export class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
export class SetLocationDto extends createZodDto(customerLocationSchema) {}
export class ReverseGeocodeQueryDto extends createZodDto(reverseGeocodeQuerySchema) {}

export class CreateBazarOrderDto extends createZodDto(createBazarOrderSchema) {}
export class CreateShiftingOrderDto extends createZodDto(createShiftingOrderSchema) {}
export class CreateMedicineOrderDto extends createZodDto(createMedicineOrderSchema) {}
export class CreateParcelOrderDto extends createZodDto(createParcelOrderSchema) {}
export class CreateLpgOrderDto extends createZodDto(createLpgOrderSchema) {}
export class ListMyOrdersQueryDto extends createZodDto(listMyOrdersQuerySchema) {}

export class ListOrdersQueryDto extends createZodDto(listOrdersQuerySchema) {}
export class OrderStatsQueryDto extends createZodDto(orderStatsQuerySchema) {}
export class UpdateOrderStatusDto extends createZodDto(updateOrderStatusSchema) {}
export class QuoteOrderDto extends createZodDto(quoteOrderSchema) {}
export class ShiftingQuoteDto extends createZodDto(shiftingQuoteSchema) {}
export class ConfirmOrderDto extends createZodDto(confirmOrderSchema) {}

export class ListCustomersQueryDto extends createZodDto(listCustomersQuerySchema) {}
export class CustomerStatsQueryDto extends createZodDto(customerStatsQuerySchema) {}
export class UpdateCustomerDto extends createZodDto(updateCustomerSchema) {}

export class PricingDto extends createZodDto(pricingSchema) {}
export class VehicleDto extends createZodDto(vehicleSchema) {}
export class UpdateVehicleDto extends createZodDto(updateVehicleSchema) {}
export class SupportSettingsDto extends createZodDto(supportSettingsSchema) {}
export class CustomerAuthDto extends createZodDto(customerAuthSchema) {}
export class DeliveryHoursDto extends createZodDto(deliveryHoursSchema) {}
export class DeliveryOptionBodyDto extends createZodDto(deliveryOptionSchema) {}
export class UpdateDeliveryOptionDto extends createZodDto(updateDeliveryOptionSchema) {}

export class ProductBodyDto extends createZodDto(productSchema) {}
export class UpdateProductDto extends createZodDto(updateProductSchema) {}
export class ProductSearchQueryDto extends createZodDto(productSearchQuerySchema) {}
export class CategoryProductsQueryDto extends createZodDto(categoryProductsQuerySchema) {}
export class ListProductsQueryDto extends createZodDto(listProductsQuerySchema) {}
export class ProductStatsQueryDto extends createZodDto(productStatsQuerySchema) {}

export class CheckReferralQueryDto extends createZodDto(checkReferralQuerySchema) {}
export class ClaimReferralDto extends createZodDto(claimReferralSchema) {}
export class ListReferralFriendsQueryDto extends createZodDto(listReferralFriendsQuerySchema) {}
export class ListReferralsQueryDto extends createZodDto(listReferralsQuerySchema) {}
export class ReferralStatsQueryDto extends createZodDto(referralStatsQuerySchema) {}
export class ReferralProgramDto extends createZodDto(referralProgramSchema) {}
export class GrantFreeDeliveryDto extends createZodDto(grantFreeDeliverySchema) {}

export class CreateAdminDto extends createZodDto(createAdminSchema) {}
export class UpdateAdminDto extends createZodDto(updateAdminSchema) {}
export class CreateRoleDto extends createZodDto(roleSchema) {}
export class UpdateRoleDto extends createZodDto(updateRoleSchema) {}
export class ListStaffQueryDto extends createZodDto(listStaffQuerySchema) {}

export class BroadcastDto extends createZodDto(broadcastSchema) {}
export class CreateHomeBannerDto extends createZodDto(homeBannerSchema) {}
export class UpdateHomeBannerDto extends createZodDto(updateHomeBannerSchema) {}
export class CreateHomeCategoryDto extends createZodDto(homeCategorySchema) {}
export class UpdateHomeCategoryDto extends createZodDto(updateHomeCategorySchema) {}
export class HomeOrderDto extends createZodDto(homeOrderSchema) {}
export class HomeSectionsDto extends createZodDto(homeSectionsSchema) {}
export class HomeServiceParamDto extends createZodDto(homeServiceParamSchema) {}
export class CreateOfferDto extends createZodDto(offerSchema) {}
export class UpdateOfferDto extends createZodDto(updateOfferSchema) {}
export class ListOffersQueryDto extends createZodDto(listOffersQuerySchema) {}
export class OfferStatsQueryDto extends createZodDto(offerStatsQuerySchema) {}
export class ListNotificationsQueryDto extends createZodDto(listNotificationsQuerySchema) {}
export class ListAdminNotificationsQueryDto extends createZodDto(listAdminNotificationsQuerySchema) {}
export class NotificationStatsQueryDto extends createZodDto(notificationStatsQuerySchema) {}
export class PushSubscriptionDto extends createZodDto(pushSubscriptionSchema) {}
export class PushRemoveDto extends createZodDto(pushRemoveSchema) {}
export class DeviceTokenDto extends createZodDto(deviceTokenSchema) {}
export class DeviceRemoveDto extends createZodDto(deviceRemoveSchema) {}
export class DashboardQueryDto extends createZodDto(dashboardQuerySchema) {}
export class ListAuditQueryDto extends createZodDto(listAuditQuerySchema) {}
export class AuditStatsQueryDto extends createZodDto(auditStatsQuerySchema) {}
