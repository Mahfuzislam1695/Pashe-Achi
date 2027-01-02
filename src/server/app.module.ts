import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core'
import { EventEmitterModule } from '@nestjs/event-emitter'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'
import { ZodValidationPipe } from 'nestjs-zod'

import { AdminsModule } from './admins/admins.module'
import { AuditModule } from './audit/audit.module'
import { AuthModule } from './auth/auth.module'
import { CatalogModule } from './catalog/catalog.module'
import { AllExceptionsFilter } from './common/all-exceptions.filter'
import { ConfigModule } from './config/config.module'
import { ENV, type Env } from './config/env'
import { DashboardModule } from './dashboard/dashboard.module'
import { GeoModule } from './geo/geo.module'
import { HealthModule } from './health/health.module'
import { NotificationsModule } from './notifications/notifications.module'
import { HomeModule } from './home/home.module'
import { OffersModule } from './offers/offers.module'
import { OrdersModule } from './orders/orders.module'
import { ProductsModule } from './products/products.module'
import { PrismaModule } from './prisma/prisma.module'
import { ReferralsModule } from './referrals/referrals.module'
import { RolesModule } from './roles/roles.module'
import { SystemModule } from './system/system.module'
import { UploadsModule } from './uploads/uploads.module'
import { UsersModule } from './users/users.module'

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
          transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
          redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
          autoLogging: { ignore: request => request.url?.includes('/health') ?? false },
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => [{ ttl: 60_000, limit: env.THROTTLE_LIMIT }],
    }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    AuditModule,
    AuthModule,
    UsersModule,
    AdminsModule,
    RolesModule,
    CatalogModule,
    ProductsModule,
    UploadsModule,
    OrdersModule,
    ReferralsModule,
    NotificationsModule,
    OffersModule,
    HomeModule,
    DashboardModule,
    GeoModule,
    SystemModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
