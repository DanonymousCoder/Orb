import fastify from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import { loggerConfig } from './logger.js';
import { healthRoutes } from './routes/health.js';
import { applicationRoutes } from './routes/applications.js';
import { authRoutes } from './routes/auth.js';

export function buildApp() {
  const app = fastify({
    logger: loggerConfig,
    trustProxy: true,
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
