import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { ProducerAuthService } from '../producer-auth.service';
import { PRODUCER_SESSION_COOKIE } from '../../auth/session-cookie.util';

// Lets a request through only with a valid Producer Portal session for an
// ACTIVE producer, and attaches the producer as req.producer.
@Injectable()
export class ProducerAuthGuard implements CanActivate {
  constructor(
    private readonly auth: ProducerAuthService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const cookies = req.cookies as Record<string, string> | undefined;
    const producerId = await this.auth.verify(
      cookies?.[PRODUCER_SESSION_COOKIE],
    );
    const producer = producerId
      ? await this.prisma.producer.findUnique({ where: { id: producerId } })
      : null;
    if (!producer || producer.status !== 'ACTIVE') {
      throw new UnauthorizedException('Please sign in to the Producer Portal');
    }
    req.producer = producer;
    return true;
  }
}
