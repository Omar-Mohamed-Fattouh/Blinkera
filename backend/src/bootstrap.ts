import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

export async function createBlinkeraApiApp(options?: { logger?: false | ('error' | 'warn' | 'log')[] }) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: true,
    ...(options?.logger !== undefined ? { logger: options.logger } : {})
  });

  const openApi = new DocumentBuilder()
    .setTitle('Blinkera API')
    .setDescription('NestJS business API for the Blinkera managed B2B marketplace. Session cookies are issued by Better Auth on the web origin.')
    .setVersion('0.1.0')
    .addCookieAuth('better-auth.session_token')
    .addTag('health')
    .addTag('identity')
    .addTag('projects')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, openApi));

  app.getHttpAdapter().getInstance().disable?.('x-powered-by');
  app.use((
    _request: unknown,
    response: { setHeader(name: string, value: string): void },
    next: () => void
  ) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (process.env.NODE_ENV === 'production') {
      response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    }
    next();
  });

  return app;
}
