import { BadRequestException, Injectable } from '@nestjs/common';
import { Producer } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  INVALID_CODE,
  LoginCodeService,
  loginCodeEmailHtml,
} from '../email/login-code.service';
import { ProducerAuthService } from './producer-auth.service';

const PORTAL_NAME = 'DCC Producer Portal';

// Producer Portal sign-in with an emailed 6-digit code. Approved producers
// and applicants get a code; suspended producers and unknown emails get the
// same response and no email.
@Injectable()
export class ProducerEmailLoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly codes: LoginCodeService,
    private readonly producerAuth: ProducerAuthService,
  ) {}

  async requestCode(rawEmail: string, ipAddress: string | null): Promise<void> {
    const email = this.codes.normalize(rawEmail);
    const producer = await this.findAllowed(email);
    await this.codes.issue({
      purpose: 'producer',
      email,
      ipAddress,
      sendTo: producer?.email ?? null,
      message: {
        subject: `Your ${PORTAL_NAME} sign-in code`,
        text: (code) =>
          `Your ${PORTAL_NAME} sign-in code is ${code}\n\nEnter it on the sign-in page within 10 minutes.\n\nIf you didn't ask to sign in, you can ignore this email.\n\nDigital Cashmere Cluster`,
        html: (code) => loginCodeEmailHtml(PORTAL_NAME, code),
      },
    });
  }

  // Returns a Producer Portal session token on success.
  async verifyCode(rawEmail: string, rawCode: string): Promise<string> {
    const email = this.codes.normalize(rawEmail);
    const markUsed = await this.codes.check('producer', email, rawCode);
    const producer = await this.findAllowed(email);
    if (!producer) throw new BadRequestException(INVALID_CODE);

    await markUsed();
    await this.auditLog.log({
      action: 'producer.signed_in_email',
      targetType: 'Producer',
      targetId: producer.id,
      metadata: { email: producer.email },
    });
    return this.producerAuth.signSessionToken(producer.id);
  }

  private findAllowed(email: string): Promise<Producer | null> {
    return this.prisma.producer.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        status: { not: 'SUSPENDED' },
      },
    });
  }
}
