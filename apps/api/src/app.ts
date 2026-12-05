import fastify from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import { loggerConfig } from './logger.js';
import { healthRoutes } from './routes/health.js';
import { applicationRoutes } from './routes/applications.js';
import { authRoutes } from './routes/auth.js';

/**
 * Trusts the configured number of reverse proxies in front of the API (TRUST_PROXY_HOPS,
 * default 1). Each appends to X-Forwarded-For, so the client address is read that many
 * entries from the right. Anything further left was supplied by the caller.
 * Fastify ignores a plain numeric hop count, hence the function.
 */
function trustedProxies(): (address: string, hop: number) => boolean {
  const configured = process.env.TRUST_PROXY_HOPS?.trim();
  const parsed = Number(configured);
  const hops = configured && Number.isInteger(parsed) && parsed >= 0 ? parsed : 1;
  return (_address, hop) => hop < hops;
}

export function buildApp() {
  const app = fastify({
    logger: loggerConfig,
    trustProxy: trustedProxies(),
    bodyLimit: 12 * 1024 * 1024, // 12 MB
  });

  // Custom error handler for readable 413 Payload Too Large messages
  app.setErrorHandler((error: { code?: string } & Error, _request, reply) => {
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      return reply.status(413).send({
        statusCode: 413,
        error: 'Payload Too Large',
        message: 'Document payload exceeds the 12 MB limit. Please select a smaller or compressed file.',
      });
    }
    return reply.send(error);
  });

  // Register sensible default error handlers and utilities
  app.register(sensible);

  // Configure CORS to allow web app origin
  const webOrigin = process.env.WEB_ORIGIN || 'http://localhost:3000';
  app.register(cors, {
    origin: [webOrigin, 'http://localhost:3000', 'http://127.0.0.1:3000'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Register API routes
  app.register(healthRoutes);
  app.register(authRoutes);
  app.register(applicationRoutes);

  return app;
}
