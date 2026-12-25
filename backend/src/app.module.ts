import {Module} from '@nestjs/common';
import {ConfigModule} from '@nestjs/config';
import {APP_GUARD} from '@nestjs/core';
import {ThrottlerGuard, ThrottlerModule} from '@nestjs/throttler';
import {CacheModule} from '@nestjs/cache-manager';
import {PrismaModule} from './prisma/prisma.module';
import {AuthModule} from './auth/auth.module';
import {VenuesModule} from './venues/venues.module';
import {OrdersModule} from './orders/orders.module';
import {MenuModule} from './menu/menu.module';
import {TablesModule} from './tables/tables.module';
import {AnalyticsModule} from './analytics/analytics.module';
import {StorageModule} from './storage/storage.module';
import {NotificationsModule} from './notifications/notifications.module';
import {StaffModule} from './staff/staff.module';
import {TableRequestsModule} from './table-requests/table-requests.module';
import {BillingModule} from './billing/billing.module';
import {TableCartModule} from "./table-cart/table-cart.module";
import {TableAssignmentsModule} from "./table-assignments/table-assignments.module";
import type {Request} from 'express';
import {clientIp, isPublicRoute, throttleTracker} from './common/throttle-tracker';

@Module({
    imports: [
        ConfigModule.forRoot({isGlobal: true}),
        // "default": 60 requests/minute per caller (see throttleTracker: staff
        // per sign-in, guests per table and IP, printer per credential).
        // Routes override it with @Throttle({default: ...}) where abuse risk
        // is higher (PIN login, orders) or polling needs more room.
        // "ip": an overall ceiling per IP that routes never override. One
        // guest phone polls up to about 32 times a minute, so this leaves
        // room for roughly 90 phones on a venue's shared Wi-Fi.
        ThrottlerModule.forRoot([
            {name: 'default', ttl: 60_000, limit: 60, getTracker: (req, context) => throttleTracker(req as Request, isPublicRoute(context))},
            {name: 'ip', ttl: 60_000, limit: 3_000, getTracker: (req) => 'ip:' + clientIp(req as Request)},
        ]),
        CacheModule.register({isGlobal: true}),
        PrismaModule,
        AuthModule,
        VenuesModule,
        OrdersModule,
        MenuModule,
        TablesModule,
        AnalyticsModule,
        StorageModule,
        NotificationsModule,
        StaffModule,
        TableRequestsModule,
        BillingModule,
        TableCartModule,
        TableAssignmentsModule,
    ],
    providers: [{provide: APP_GUARD, useClass: ThrottlerGuard}],
})
export class AppModule {
}