import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnv } from './config/env';
import { keepConnections } from './http-connections';
import { buildOpenApiDocument } from './openapi';

async function bootstrap(): Promise<void> {
  // Local development reads apps/api/.env; hosting provides real environment variables.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const env = loadEnv(process.env);

  // rawBody: Stripe signs the exact bytes of a webhook.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app, env);
  if (env.NODE_ENV !== 'production') {
    SwaggerModule.setup('api/docs', app, buildOpenApiDocument(app));
  }
  app.enableShutdownHooks();
  keepConnections(app.getHttpServer());
  await app.listen(env.PORT);
}

void bootstrap();
