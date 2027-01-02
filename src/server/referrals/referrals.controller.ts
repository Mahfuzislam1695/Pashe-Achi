import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { AdminReferralDto, CustomerReferralDto, PagedList, Paginated, ReferralCheckDto, ReferralFriendDto, ReferralProgram, ReferralStatsDto, ReferralSummaryDto } from '@/shared'

import { Actor, type AuditActor } from '../audit/actor'
import type { CustomerPrincipal } from '../auth/auth.types'
import { AdminGuard, Can, CurrentCustomer, CustomerGuard } from '../auth/guards'
import { CheckReferralQueryDto, ClaimReferralDto, GrantFreeDeliveryDto, IdParamDto, ListReferralFriendsQueryDto, ListReferralsQueryDto, ReferralProgramDto, ReferralStatsQueryDto } from '../common/dto'
import { ReferralsService } from './referrals.service'

/** Refer & share for customers: their code, their friends and their free deliveries. */
@ApiTags('Referrals')
@Controller('referrals')
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get('check')
  // Typing a code checks it a few times; guessing codes this way would take centuries.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: "Whether a code is a customer's, and their first name (public, for the sign-up form)" })
  check(@Query() query: CheckReferralQueryDto): Promise<ReferralCheckDto> {
    return this.referrals.check(query.code)
  }

  @Get('me')
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('pa_at')
  @ApiOperation({ summary: 'My code, how many friends joined and count, the next reward and my free deliveries' })
  me(@CurrentCustomer() customer: CustomerPrincipal): Promise<ReferralSummaryDto> {
    return this.referrals.summary(customer.id)
  }

  @Get('me/friends')
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('pa_at')
  @ApiOperation({ summary: 'The friends who joined with my code, newest first (first names only)' })
  friends(@CurrentCustomer() customer: CustomerPrincipal, @Query() query: ListReferralFriendsQueryDto): Promise<Paginated<ReferralFriendDto>> {
    return this.referrals.friends(customer.id, query)
  }

  @Post('claim')
  @HttpCode(200)
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('pa_at')
  @ApiOperation({ summary: "Add a friend's code after signing up (once, before the first order)" })
  claim(@CurrentCustomer() customer: CustomerPrincipal, @Body() body: ClaimReferralDto, @Actor() actor: AuditActor): Promise<ReferralSummaryDto> {
    return this.referrals.claim(customer.id, body.code, actor)
  }
}

@ApiTags('Admin: referrals')
@ApiCookieAuth('pa_admin_at')
@UseGuards(AdminGuard)
@Can('referrals.view')
@Controller('admin')
export class AdminReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get('referrals')
  @ApiOperation({ summary: 'Numbered pages of referrals, newest first: search either person or a code; filter by status, inviter and joining day' })
  list(@Query() query: ListReferralsQueryDto): Promise<PagedList<AdminReferralDto>> {
    return this.referrals.list(query)
  }

  @Get('referrals/stats')
  @ApiOperation({ summary: 'The matching referrals by status, and the whole program so far: rewards, free deliveries, taka waived, top referrers' })
  stats(@Query() query: ReferralStatsQueryDto): Promise<ReferralStatsDto> {
    return this.referrals.stats(query)
  }

  @Put('referrals/settings')
  @Can('referrals.edit')
  @ApiOperation({ summary: 'The rules: how many friends earn how many free deliveries, when a friend counts, and where a free delivery works' })
  updateProgram(@Actor() actor: AuditActor, @Body() body: ReferralProgramDto): Promise<ReferralProgram> {
    return this.referrals.updateProgram(body, actor)
  }

  @Get('customers/:id/referral')
  @Can('customers.view')
  @ApiOperation({ summary: "A customer's code, inviter, friends and free deliveries" })
  customer(@Param() { id }: IdParamDto): Promise<CustomerReferralDto> {
    return this.referrals.forCustomer(id)
  }

  @Post('customers/:id/free-deliveries')
  @HttpCode(200)
  @Can('referrals.grant')
  @ApiOperation({ summary: 'Give a customer free deliveries' })
  grant(@Actor() actor: AuditActor, @Param() { id }: IdParamDto, @Body() body: GrantFreeDeliveryDto): Promise<CustomerReferralDto> {
    return this.referrals.grant(id, body, actor)
  }

  @Delete('free-deliveries/:id')
  @HttpCode(204)
  @Can('referrals.grant')
  @ApiOperation({ summary: 'Take back an unused free delivery' })
  async revoke(@Actor() actor: AuditActor, @Param() { id }: IdParamDto) {
    await this.referrals.revoke(id, actor)
  }
}
