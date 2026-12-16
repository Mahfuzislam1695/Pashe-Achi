import { Module } from '@nestjs/common'

import { UploadsModule } from '../uploads/uploads.module'
import { AdminProductsController, ProductsController } from './products.controller'
import { ProductsService } from './products.service'

@Module({
  imports: [UploadsModule],
  controllers: [ProductsController, AdminProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
