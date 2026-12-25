import {NestFactory} from '@nestjs/core';
import {Logger} from '@nestjs/common';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {ValidationPipe} from '@nestjs/common';
import helmet from 'helmet';
import compression from 'compression';
import {AppModule} from './app.module';
import {requiredAppUrl} from './common/app-urls';
import * as Sentry from '@sentry/nestjs';

if (process.env.SENTRY_DSN) {
    Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0.1 });
}

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {rawBody: true}); // rawBody needed for Stripe webhook signature verification
    const logger = new Logger('Bootstrap');

    // Behind a hosting proxy (Railway, Render, a load balancer) the socket
    // address is the proxy's, so rate limits and the PIN lockout would treat
    // every visitor as one. Set TRUST_PROXY_HOPS to the number of proxies in
    // front of the API (1 on Railway). Leave it unset only when clients
    // connect directly: trusting X-Forwarded-For without a proxy lets anyone
    // pick their own IP.
    const hops = process.env.TRUST_PROXY_HOPS;
    if (hops !== undefined && hops !== '') {
        const count = Number(hops);
        if (!Number.isInteger(count) || count < 0) throw new Error('TRUST_PROXY_HOPS must be a whole number.');
        app.set('trust proxy', count);
    } else if (process.env.NODE_ENV === 'production') {
        logger.warn('TRUST_PROXY_HOPS is not set. If the API runs behind a proxy, every client shares one rate-limit bucket.');
    }

    app.use(helmet());
    app.use(compression());

    app.enableCors({
        origin: requiredAppUrl('FRONTEND_URL'),
        credentials: true,
    });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );

    const port = process.env.PORT ?? 4000;
    await app.listen(port);
    logger.log(`DineFlow API listening on :${port}`);
}

bootstrap();