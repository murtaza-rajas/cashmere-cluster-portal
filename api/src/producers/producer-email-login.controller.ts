import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { ProducerEmailLoginService } from './producer-email-login.service';
import { ProducerAuthService } from './producer-auth.service';
import {
  RequestEmailCodeDto,
  VerifyEmailCodeDto,
} from '../auth/email-login/email-login.dto';
import {
  PRODUCER_SESSION_COOKIE,
  sessionCookieOptions,
} from '../auth/session-cookie.util';
import { clientIp } from '../common/client-ip';

// Under /auth so the web app's existing /auth/* proxy rule reaches it.
@Controller('auth/producer-email')
export class ProducerEmailLoginController {
  constructor(
    private readonly login: ProducerEmailLoginService,
    private readonly producerAuth: ProducerAuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('request')
  @HttpCode(202)
  async request(@Body() dto: RequestEmailCodeDto, @Req() req: Request) {
    await this.login.requestCode(dto.email, clientIp(req));
    return {
      message:
        'If this email belongs to a Producer Portal account, a sign-in code is on its way.',
    };
  }

  @Post('verify')
  @HttpCode(200)
  async verify(
    @Body() dto: VerifyEmailCodeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = await this.login.verifyCode(dto.email, dto.code);
    res.cookie(PRODUCER_SESSION_COOKIE, token, {
      ...sessionCookieOptions(this.config),
      maxAge: this.producerAuth.sessionMaxAgeMs,
    });
    return { ok: true };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(PRODUCER_SESSION_COOKIE, sessionCookieOptions(this.config));
    return { ok: true };
  }
}
