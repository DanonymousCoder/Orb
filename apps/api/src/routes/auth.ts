import type { FastifyPluginAsync } from 'fastify';
import {
  signSession,
  extractAndVerifySession,
  verifyStaffCredentials,
  buildSessionCookieHeader,
  buildClearCookieHeader,
  revokePresentedSessions,
} from '../auth/session.js';
import { createFailureLimiter, createRateLimiter } from '../auth/rate-limit.js';

const loginRateLimiter = createRateLimiter({
  name: 'auth-login',
  envVarMax: 'RATE_LIMIT_LOGIN_MAX',
  envVarWindowMs: 'RATE_LIMIT_LOGIN_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please wait a minute and try again.',
});

const accountFailures = createFailureLimiter({
  name: 'auth-login-account',
  envVarMax: 'RATE_LIMIT_LOGIN_ACCOUNT_MAX',
  windowMs: 15 * 60 * 1000,
  max: 20,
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

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return reply.badRequest('Email and password are required');
    }

    const account = email.trim().toLowerCase().slice(0, 254);
    const wait = accountFailures.retryAfter(account);
    if (wait > 0) {
      reply.header('Retry-After', wait);
      return reply.tooManyRequests('Too many failed sign-ins for this account. Try again later.');
    }

    const user = verifyStaffCredentials(email, password);
    if (!user) {
      accountFailures.recordFailure(account);
      return reply.unauthorized('Invalid email or password');
    }
    accountFailures.clear(account);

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

  // POST /auth/logout - end the session here and clear the cookie
  fastify.post('/auth/logout', async (req, reply) => {
    await revokePresentedSessions(req);
    reply.header('Set-Cookie', buildClearCookieHeader());
    return { success: true, message: 'Logged out successfully' };
  });
};
