import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { StaffModule } from '../staff/staff.module';
import { EmailModule } from '../email/email.module';
import { DesignsModule } from '../designs/designs.module';
import { DesignersService } from './designers.service';
import { DesignerAuthService } from './designer-auth.service';
import { DesignerAuthGuard } from './guards/designer-auth.guard';
import { DesignerEmailLoginService } from './designer-email-login.service';
import { DesignerEmailLoginController } from './designer-email-login.controller';
import {
  DesignerApplicationController,
  DesignerCatalogController,
  DesignerPortalController,
} from './designers.controller';

// DCC Designer Hub (Phase 1). The JWT module here has no secret of its own —
// DesignerAuthService always passes its derived designer secret explicitly.
@Module({
  imports: [StaffModule, EmailModule, DesignsModule, JwtModule.register({})],
  controllers: [
    DesignerCatalogController,
    DesignerPortalController,
    DesignerEmailLoginController,
    DesignerApplicationController,
  ],
  providers: [
    DesignersService,
    DesignerAuthService,
    DesignerAuthGuard,
    DesignerEmailLoginService,
  ],
})
export class DesignersModule {}
