import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

// Level 2 (the Designer Workspace) opens only once DCC Admin has approved the
// designer. Runs after DesignerAuthGuard, which sets req.designer.
@Injectable()
export class DesignerApprovedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.designer?.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Your Designer Workspace opens when DCC has approved your application.',
      );
    }
    return true;
  }
}
