import { Module } from '@nestjs/common'

import { CatalogModule } from '../catalog/catalog.module'
import { ReferralsModule } from '../referrals/referrals.module'
import { AdminOrdersController, OrdersController } from './orders.controller'
import { OrdersService } from './orders.service'

@Module({
  // ReferralsModule: free deliveries, and counting a friend's first order.
  imports: [CatalogModule, ReferralsModule],
  controllers: [OrdersController, AdminOrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
