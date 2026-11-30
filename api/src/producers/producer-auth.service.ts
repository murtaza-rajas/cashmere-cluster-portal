import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac } from 'crypto';

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Producer Portal sessions: a JWT in its own cookie, signed with a key
// derived from JWT_SECRET for this purpose only — so a producer token is
// never valid as a member, staff or designer token (same approach as
// DesignerAuthService).
@Injectable()
export class ProducerAuthService {
  readonly sessionMaxAgeMs = SESSION_TTL_SECONDS * 1000;
  private readonly secret: string;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.secret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('dcc-producer-session')
      .digest('hex');
  }

  signSessionToken(producerId: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: producerId, typ: 'producer' },
      { secret: this.secret, expiresIn: SESSION_TTL_SECONDS },
    );
  }

  // The producer id, or null for a missing, expired or forged token.
  async verify(token: string | undefined): Promise<string | null> {
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; typ: string }>(
        token,
        { secret: this.secret },
      );
      return payload.typ === 'producer' ? payload.sub : null;
    } catch {
      return null;
    }
  }
}
