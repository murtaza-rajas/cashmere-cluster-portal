import { BadRequestException, Injectable } from '@nestjs/common';
import { Designer } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  INVALID_CODE,
  LoginCodeService,
  loginCodeEmailHtml,
} from '../email/login-code.service';
import { DesignerAuthService } from './designer-auth.service';

const HUB_NAME = 'DCC Designer Hub';

// Designer Hub sign-in with an emailed 6-digit code. Only ACTIVE designers
// get a code; anyone else gets the same response and no email.
@Injectable()
export class DesignerEmailLoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly codes: LoginCodeService,
    private readonly designerAuth: DesignerAuthService,
  ) {}

  async requestCode(rawEmail: string, ipAddress: string | null): Promise<void> {
    const email = this.codes.normalize(rawEmail);
    const designer = await this.findAllowed(email);
    await this.codes.issue({
      purpose: 'designer',
      email,
      ipAddress,
      sendTo: designer?.email ?? null,
      message: {
        subject: `Your ${HUB_NAME} sign-in code`,
        text: (code) =>
          `Your ${HUB_NAME} sign-in code is ${code}\n\nEnter it on the sign-in page within 10 minutes.\n\nIf you didn't ask to sign in, you can ignore this email.\n\nDigital Cashmere Cluster`,
        html: (code) => loginCodeEmailHtml(HUB_NAME, code),
      },
    });
  }

  // Returns a Designer Hub session token on success.
  async verifyCode(rawEmail: string, rawCode: string): Promise<string> {
    const email = this.codes.normalize(rawEmail);
    const markUsed = await this.codes.check('designer', email, rawCode);
    const designer = await this.findAllowed(email);
    if (!designer) throw new BadRequestException(INVALID_CODE);

    await markUsed();
    await this.auditLog.log({
      action: 'designer.signed_in_email',
      targetType: 'Designer',
      targetId: designer.id,
      metadata: { email: designer.email },
    });
    return this.designerAuth.signSessionToken(designer.id);
  }

  private findAllowed(email: string): Promise<Designer | null> {
    return this.prisma.designer.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        status: { not: 'SUSPENDED' },
      },
    });
  }
}
