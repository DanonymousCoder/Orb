import type { FastifyPluginAsync } from 'fastify';
import {
  signSession,
  extractAndVerifySession,
  verifyStaffCredentials,
  buildSessionCookieHeader,
  buildClearCookieHeader,
} from '../auth/session.js';
import { createRateLimiter } from '../auth/rate-limit.js';

const loginRateLimiter = createRateLimiter({
  name: 'auth-login',
  envVarMax: 'RATE_LIMIT_LOGIN_MAX',
  envVarWindowMs: 'RATE_LIMIT_LOGIN_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please wait a minute and try again.',
});

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /auth/login - authenticate staff credentials from environment variables (rate limited)
  fastify.post<{
    Body: {
      email?: string;
      password?: string;
    };
  }>('/auth/login', { preHandler: [loginRateLimiter] }, async (req, reply) => {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return reply.badRequest('Email and password are required');
    }

    const user = verifyStaffCredentials(email, password);
    if (!user) {
      return reply.unauthorized('Invalid email or password');
    }

    const token = signSession(user);

    // Set HttpOnly, Secure-in-production, SameSite-configured session cookie
    reply.header('Set-Cookie', buildSessionCookieHeader(token));

    return {
      success: true,
      user,
      token,
    };
  });

  // GET /auth/me - inspect verified session
  fastify.get('/auth/me', async (req, reply) => {
    const user = extractAndVerifySession(req);
    if (!user) {
      return reply.unauthorized('Valid staff session required');
    }
    return { user };
  });

  // POST /auth/logout - clear session cookie
  fastify.post('/auth/logout', async (_req, reply) => {
    reply.header('Set-Cookie', buildClearCookieHeader());
    return { success: true, message: 'Logged out successfully' };
  });
};
