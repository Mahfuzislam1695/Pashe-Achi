import { Module } from '@nestjs/common'

import { CatalogModule } from '../catalog/catalog.module'
import { AdminReferralsController, ReferralsController } from './referrals.controller'
import { ReferralsService } from './referrals.service'

@Module({
  // The program's rules travel in the catalog.
  imports: [CatalogModule],
  controllers: [ReferralsController, AdminReferralsController],
  providers: [ReferralsService],
  exports: [ReferralsService],
})
export class ReferralsModule {}
