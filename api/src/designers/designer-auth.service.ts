import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac } from 'crypto';

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Designer Hub sessions: a JWT in its own cookie, signed with a key derived
// from JWT_SECRET for this purpose only — so a designer token is never valid
// as a member token (or the other way round), without adding a new secret to
// the server's settings.
@Injectable()
export class DesignerAuthService {
  readonly sessionMaxAgeMs = SESSION_TTL_SECONDS * 1000;
  private readonly secret: string;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.secret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('dcc-designer-session')
      .digest('hex');
  }

  signSessionToken(designerId: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: designerId, typ: 'designer' },
      { secret: this.secret, expiresIn: SESSION_TTL_SECONDS },
    );
  }

  // The designer id, or null for a missing, expired or forged token.
  async verify(token: string | undefined): Promise<string | null> {
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; typ: string }>(
        token,
        { secret: this.secret },
      );
      return payload.typ === 'designer' ? payload.sub : null;
    } catch {
      return null;
    }
  }
}
