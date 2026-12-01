import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { StaffModule } from '../staff/staff.module';
import { EmailModule } from '../email/email.module';
import { ProducersService } from './producers.service';
import { ProducerAuthService } from './producer-auth.service';
import { ProducerAuthGuard } from './guards/producer-auth.guard';
import { ProducerEmailLoginService } from './producer-email-login.service';
import { ProducerEmailLoginController } from './producer-email-login.controller';
import {
  ProducerApplicationController,
  ProducerCatalogController,
  ProducerPortalController,
} from './producers.controller';

// DCC Producer Portal (Phase 1, first step 2026-11-30): producers in the
// Admin, producer sign-in and the factory profile. The JWT module has no
// secret of its own — ProducerAuthService passes its derived secret.
@Module({
  imports: [StaffModule, EmailModule, JwtModule.register({})],
  controllers: [
    ProducerCatalogController,
    ProducerPortalController,
    ProducerEmailLoginController,
    ProducerApplicationController,
  ],
  providers: [
    ProducersService,
    ProducerAuthService,
    ProducerAuthGuard,
    ProducerEmailLoginService,
  ],
})
export class ProducersModule {}
