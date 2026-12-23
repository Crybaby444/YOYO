import { Body, Controller, Delete, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { ChangeEmailRequestSchema, EmailChangeSchema, type EmailChange, type PublicUser } from '@yoyo/shared';
import type { Request } from 'express';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { ApiErrors } from '../common/api-errors';
import { RateLimiter } from '../common/rate-limiter';
import { RATE_LIMITS } from '../common/rate-limits';
import { clientIp } from '../common/request-meta';
import { AuthGuard } from './auth.guard';
import { CurrentSession, CurrentUser } from './current-user.decorator';
import { EmailChangeService } from './email-change.service';

class ChangeEmailDto extends createZodDto(ChangeEmailRequestSchema) {}
class EmailChangeDto extends createZodDto(EmailChangeSchema) {}

/** Changing the account's email: ask, see what is waiting, send the link again, cancel (Settings → Account). */
@ApiTags('me')
@Controller('me/email-change')
@UseGuards(AuthGuard)
export class EmailChangeController {
  constructor(
    private readonly changes: EmailChangeService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get()
  @ZodResponse({ status: 200, type: EmailChangeDto, description: 'The change waiting for its link, if any' })
  @ApiErrors(401, 403)
  status(@CurrentUser() user: PublicUser): Promise<EmailChange> {
    return this.changes.status(user.id);
  }

  @Post()
  @HttpCode(200)
  @ZodResponse({
    status: 200,
    type: EmailChangeDto,
    description:
      'A link is on its way to the new address and a notice to the current one; nothing changed yet',
  })
  @ApiErrors(400, 401, 403, 409, 429, 503)
  request(
    @CurrentUser() user: PublicUser,
    @CurrentSession() sessionId: string,
    @Body() body: ChangeEmailDto,
    @Req() req: Request,
  ): Promise<EmailChange> {
    this.limiter.hit(RATE_LIMITS.passwordCheck(user.id));
    return this.changes.request(user.id, sessionId, body, clientIp(req));
  }

  @Post('resend')
  @HttpCode(200)
  @ZodResponse({ status: 200, type: EmailChangeDto, description: 'The link was sent again' })
  @ApiErrors(401, 403, 404, 429, 503)
  resend(
    @CurrentUser() user: PublicUser,
    @CurrentSession() sessionId: string,
    @Req() req: Request,
  ): Promise<EmailChange> {
    return this.changes.resend(user.id, sessionId, clientIp(req));
  }

  @Delete()
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Cancelled: the links stop working, the email stays' })
  @ApiErrors(401, 403)
  cancel(@CurrentUser() user: PublicUser): Promise<void> {
    return this.changes.cancel(user.id);
  }
}
