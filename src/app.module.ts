import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { LocationsModule } from './locations/locations.module';
import { MessagingModule } from './messaging/messaging.module';
import { PosModule } from './pos/pos.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { TenantsModule } from './tenants/tenants.module';
import { UsersModule } from './users/users.module';
import { WorkforceModule } from './workforce/workforce.module';
import { AuditModule } from './audit/audit.module';
import { CartsModule } from './carts/carts.module';
import { ChatsModule } from './chats/chats.module';
import { CriminalRecordsModule } from './criminalrecords/criminalrecords.module';
import { InformationCartsModule } from './informationcarts/informationcarts.module';
import { MembersModule } from './members/members.module';
import { SuppliersMembersModule } from './suppliersmembers/suppliersmembers.module';
import { SuppliesModule } from './supplies/supplies.module';
import { OrdersModule } from './orders/orders.module';
import { CentralsModule } from './centrals/centrals.module';
import { DeliverysModule } from './deliverys/deliverys.module';
import { ReceiptsModule } from './receipts/receipts.module';
import { TimelinesModule } from './timelines/timelines.module';
import { TrackingTestsModule } from './tracking.tests/tracking.tests.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { SignInsModule } from './sign-ins/sign-ins.module';
import { OperatorsModule } from './operators/operators.module';
import { QuantitiesModule } from './quantities/quantities.module';
import { RequestReviewsModule } from './request-reviews/request-reviews.module';
import { TrackingModule } from './trackings/tracking.module';
import { CentralDispatchModule } from './central-dispatchs/central-dispatch.module';
import { OperatorPortalModule } from './operator-portals/operator-portal.module';
import { QuantityControlsModule } from './quantity-controls/quantity-controls.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    DatabaseModule,
    HealthModule,
    AuthModule,
    TenantsModule,
    UsersModule,
    LocationsModule,
    CatalogModule,
    PosModule,
    SuppliersModule,
    WorkforceModule,
    MessagingModule,
    AuditModule,
    CartsModule,
    ChatsModule,
    CriminalRecordsModule,
    InformationCartsModule,
    MembersModule,
    SuppliersMembersModule,
    SuppliesModule,
    OrdersModule,
    CentralsModule,
    DeliverysModule,
    ReceiptsModule,
    TimelinesModule,
    AssignmentsModule,
    TrackingTestsModule,
    SignInsModule,
    OperatorsModule,
    QuantitiesModule,
    RequestReviewsModule,
    TrackingModule,
    CentralDispatchModule,
    OperatorPortalModule,
    QuantityControlsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
