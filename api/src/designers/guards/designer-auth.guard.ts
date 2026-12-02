import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { DesignerAuthService } from '../designer-auth.service';
import { DESIGNER_SESSION_COOKIE } from '../../auth/session-cookie.util';

// Lets a request through only with a valid Designer Hub session, and
// attaches the designer as req.designer. Applicants (Level 1) and declined
// applicants get in too, to follow their application; suspended don't.
// Level 2 routes add DesignerApprovedGuard on top.
@Injectable()
export class DesignerAuthGuard implements CanActivate {
  constructor(
    private readonly auth: DesignerAuthService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const cookies = req.cookies as Record<string, string> | undefined;
    const designerId = await this.auth.verify(
      cookies?.[DESIGNER_SESSION_COOKIE],
    );
    const designer = designerId
      ? await this.prisma.designer.findUnique({ where: { id: designerId } })
      : null;
    if (!designer || designer.status === 'SUSPENDED') {
      throw new UnauthorizedException('Please sign in to the Designer Hub');
    }
    req.designer = designer;
    return true;
  }
}
