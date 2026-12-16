import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from '@nestjs/common'
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import type { CatalogDto, CustomerAuthSettings, DeliveryHours, DeliveryOptionDto, Pricing, SupportSettings, VehicleDto } from '@/shared'

import { Actor, type AuditActor } from '../audit/actor'
import { AdminGuard, Can } from '../auth/guards'
import {
  CustomerAuthDto,
  DeliveryHoursDto,
  DeliveryOptionBodyDto,
  IdParamDto,
  PricingDto,
  SupportSettingsDto,
  UpdateDeliveryOptionDto,
  UpdateVehicleDto,
  VehicleDto as VehicleBodyDto,
} from '../common/dto'
import { CatalogService } from './catalog.service'

@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOperation({ summary: 'Fees, active vehicles and delivery types, and the support line (public)' })
  get(): Promise<CatalogDto> {
    return this.catalog.getCatalog()
  }
}

@ApiTags('Admin: catalog')
@ApiCookieAuth('pa_admin_at')
@UseGuards(AdminGuard)
@Controller('admin/catalog')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  // Any admin: the order page needs the vehicles, and the fees are public anyway (GET /catalog).
  @ApiOperation({ summary: 'Catalog including inactive vehicles and delivery types' })
  get(): Promise<CatalogDto> {
    return this.catalog.getCatalog(true)
  }

  @Put('pricing')
  @Can('catalog.edit')
  updatePricing(@Actor() actor: AuditActor, @Body() body: PricingDto): Promise<Pricing> {
    return this.catalog.updatePricing(body, actor)
  }

  @Put('support')
  @Can('catalog.edit')
  updateSupport(@Actor() actor: AuditActor, @Body() body: SupportSettingsDto): Promise<SupportSettings> {
    return this.catalog.updateSupport(body, actor)
  }

  @Put('customer-auth')
  @Can('catalog.customer_signin')
  @ApiOperation({ summary: 'Whether customers sign up and log in with a password' })
  updateCustomerAuth(@Actor() actor: AuditActor, @Body() body: CustomerAuthDto): Promise<CustomerAuthSettings> {
    return this.catalog.updateCustomerAuth(body, actor)
  }

  @Put('delivery-hours')
  @Can('catalog.edit')
  @ApiOperation({ summary: 'The ডেলিভারি টাইম windows per service (empty list: any time)' })
  updateDeliveryHours(@Actor() actor: AuditActor, @Body() body: DeliveryHoursDto): Promise<DeliveryHours> {
    return this.catalog.updateDeliveryHours(body, actor)
  }

  @Post('vehicles')
  @Can('catalog.edit')
  createVehicle(@Actor() actor: AuditActor, @Body() body: VehicleBodyDto): Promise<VehicleDto> {
    return this.catalog.createVehicle(body, actor)
  }

  @Patch('vehicles/:id')
  @Can('catalog.edit')
  updateVehicle(@Actor() actor: AuditActor, @Param() { id }: IdParamDto, @Body() body: UpdateVehicleDto): Promise<VehicleDto> {
    return this.catalog.updateVehicle(id, body, actor)
  }

  @Post('delivery-options')
  @Can('catalog.edit')
  @ApiOperation({ summary: 'Add a delivery type to the bazar or medicine form (নরমাল, ইমার্জেন্সি, …)' })
  createDeliveryOption(@Actor() actor: AuditActor, @Body() body: DeliveryOptionBodyDto): Promise<DeliveryOptionDto> {
    return this.catalog.createDeliveryOption(body, actor)
  }

  @Patch('delivery-options/:id')
  @Can('catalog.edit')
  @ApiOperation({ summary: "Change a delivery type (a service's last active one can't be turned off)" })
  updateDeliveryOption(@Actor() actor: AuditActor, @Param() { id }: IdParamDto, @Body() body: UpdateDeliveryOptionDto): Promise<DeliveryOptionDto> {
    return this.catalog.updateDeliveryOption(id, body, actor)
  }

  @Delete('delivery-options/:id')
  @Can('catalog.edit')
  @HttpCode(204)
  @ApiOperation({ summary: "Delete a delivery type (orders keep its name; a service's last active one can't be deleted)" })
  async deleteDeliveryOption(@Actor() actor: AuditActor, @Param() { id }: IdParamDto) {
    await this.catalog.deleteDeliveryOption(id, actor)
  }
}
