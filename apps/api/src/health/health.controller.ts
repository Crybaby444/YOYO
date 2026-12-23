import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { HealthResponseSchema, type HealthResponse } from '@yoyo/shared';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { PrismaService } from '../prisma/prisma.service';
import { API_VERSION } from '../version';

class HealthResponseDto extends createZodDto(HealthResponseSchema) {}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOkResponse({ type: HealthResponseDto, description: 'API and database are up' })
  @ApiServiceUnavailableResponse({ type: HealthResponseDto, description: 'Database is unreachable' })
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const up = await this.prisma.isHealthy();
    if (!up) res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status: up ? 'ok' : 'degraded', db: up ? 'up' : 'down', version: API_VERSION };
  }

  /**
   * "The process answers", for Render's health check (every few seconds) and the ping that keeps the free
   * server awake. It must never touch the database: asked that often, the database could not sleep and
   * would use up its monthly hours (2026-12-17). Whether the database is up is `GET /health`.
   */
  @Get('live')
  @ApiExcludeEndpoint()
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
