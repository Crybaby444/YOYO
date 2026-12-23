import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AdminEditListingRequestSchema,
  ADMIN_LISTINGS_PAGE_SIZE,
  AdminListingResponseSchema,
  AdminListingsQuerySchema,
  AdminListingsResponseSchema,
  MoveListingCategoryRequestSchema,
  type AdminListingResponse,
  type AdminListingsResponse,
  type PublicUser,
} from '@yoyo/shared';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard, Section } from '../auth/roles.guard';
import { ApiErrors } from '../common/api-errors';
import { ModerationService } from './moderation.service';

class AdminListingsQueryDto extends createZodDto(AdminListingsQuerySchema) {}
class AdminListingsResponseDto extends createZodDto(AdminListingsResponseSchema) {}
class AdminListingResponseDto extends createZodDto(AdminListingResponseSchema) {}
class MoveListingCategoryDto extends createZodDto(MoveListingCategoryRequestSchema) {}

/** Listing moderation (spec §4.8; reports only since 2026-12-18). Administrators only. */
class AdminEditListingDto extends createZodDto(AdminEditListingRequestSchema) {}

@ApiTags('admin')
@Controller('admin/listings')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN')
@Section('moderation')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get()
  @ZodResponse({
    status: 200,
    type: AdminListingsResponseDto,
    description: `Listings in a status (published by default) or a category («Other»), oldest first, ${ADMIN_LISTINGS_PAGE_SIZE} a page`,
  })
  @ApiErrors(400, 401, 403)
  async queue(@Query() query: AdminListingsQueryDto): Promise<AdminListingsResponse> {
    return this.moderation.queue(query.status, query.page, query.category);
  }

  @Patch(':id')
  @ZodResponse({
    status: 200,
    type: AdminListingResponseDto,
    description: 'The listing with the administrator’s fixes; logged, the owner is told',
  })
  @ApiErrors(400, 401, 403, 404, 409)
  async edit(
    @CurrentUser() admin: PublicUser,
    @Param('id') id: string,
    @Body() body: AdminEditListingDto,
  ): Promise<AdminListingResponse> {
    return { listing: await this.moderation.edit(id, admin, body) };
  }

  @Post(':id/category')
  @HttpCode(200)
  @ZodResponse({
    status: 200,
    type: AdminListingResponseDto,
    description: 'Filed under another category; the status stays and the owner gets an email',
  })
  @ApiErrors(400, 401, 403, 404, 409)
  async moveCategory(
    @CurrentUser() admin: PublicUser,
    @Param('id') id: string,
    @Body() body: MoveListingCategoryDto,
  ): Promise<AdminListingResponse> {
    return { listing: await this.moderation.moveCategory(id, admin, body.categoryId, body.version) };
  }
}
