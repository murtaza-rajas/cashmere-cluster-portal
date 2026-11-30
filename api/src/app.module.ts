import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { MembersModule } from './members/members.module';
import { StaffModule } from './staff/staff.module';
import { HealthModule } from './health/health.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { DataSubjectRequestsModule } from './data-subject-requests/data-subject-requests.module';
import { BenefitsModule } from './benefits/benefits.module';
import { SiteImagesModule } from './site-images/site-images.module';
import { EventsModule } from './events/events.module';
import { CareGuidesModule } from './care-guides/care-guides.module';
import { ReportsModule } from './reports/reports.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { StaffDashboardModule } from './staff-dashboard/staff-dashboard.module';
import { DesignsModule } from './designs/designs.module';
import { DesignersModule } from './designers/designers.module';
import { ProducersModule } from './producers/producers.module';
import { MongoliaModule } from './mongolia/mongolia.module';
import { OrdersModule } from './orders/orders.module';
import { StoriesModule } from './stories/stories.module';
import { MembershipLevelsModule } from './membership-levels/membership-levels.module';
import { NewsletterCampaignsModule } from './newsletter-campaigns/newsletter-campaigns.module';
import { StoryCategoriesModule } from './story-categories/story-categories.module';
import { ShopifyAdminModule } from './shopify-admin/shopify-admin.module';
import { ExclusiveCollectionsModule } from './exclusive-collections/exclusive-collections.module';
import { ScheduleModule } from '@nestjs/schedule';
import { MembershipExpiryModule } from './membership-expiry/membership-expiry.module';
import { HomepageUpdatesModule } from './homepage-updates/homepage-updates.module';
import { ShowcaseModule } from './showcase/showcase.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuditLogModule,
    MembersModule,
    AuthModule,
    StaffModule,
    HealthModule,
    WebhooksModule,
    DataSubjectRequestsModule,
    BenefitsModule,
    SiteImagesModule,
    EventsModule,
    CareGuidesModule,
    ReportsModule,
    IntegrationsModule,
    StaffDashboardModule,
    DesignsModule,
    DesignersModule,
    ProducersModule,
    MongoliaModule,
    OrdersModule,
    StoriesModule,
    MembershipLevelsModule,
    NewsletterCampaignsModule,
    StoryCategoriesModule,
    ShopifyAdminModule,
    ExclusiveCollectionsModule,
    MembershipExpiryModule,
    HomepageUpdatesModule,
    ShowcaseModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
