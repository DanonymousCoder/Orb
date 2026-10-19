import fastify from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import { loggerConfig } from './logger.js';
import { healthRoutes } from './routes/health.js';
import { applicationRoutes } from './routes/applications.js';

export function buildApp() {
  const app = fastify({
    logger: loggerConfig,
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
  app.register(applicationRoutes);

  return app;
}
