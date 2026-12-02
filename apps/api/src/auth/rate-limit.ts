import type { FastifyRequest, FastifyReply } from 'fastify';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  envVarMax?: string;
  envVarWindowMs?: string;
  message?: string;
  name?: string;
}

const limitStores = new Map<string, Map<string, { count: number; resetAt: number }>>();

/**
 * Clear all in-memory rate limit stores. Useful for test teardown.
 */
export function resetRateLimits(): void {
  limitStores.clear();
}

function resolveEnvInt(envVar: string | undefined, fallback: number): number {
  if (!envVar) return fallback;
  const val = process.env[envVar];
  if (!val) return fallback;
  const parsed = parseInt(val, 10);
  return isNaN(parsed) || parsed <= 0 ? fallback : parsed;
}

/**
 * The client address as resolved by Fastify from the trusted proxy hops
 * (see TRUST_PROXY_HOPS). The raw X-Forwarded-For header is never read here,
 * because its left-hand entries are whatever the caller chose to send.
 */
export function getClientIp(req: FastifyRequest): string {
  return req.ip || '127.0.0.1';
}

const PRUNE_THRESHOLD = 1000;

function pruneExpired(store: Map<string, { resetAt: number }>, now: number): void {
  for (const [key, record] of store) {
    if (now >= record.resetAt) store.delete(key);
  }
}

/**
 * Creates a Fastify preHandler hook that enforces a sliding window rate limit per client IP.
 * The limit and window can be overridden dynamically by environment variables.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const storeKey = options.name || `store-${Math.random()}`;

  return async (req: FastifyRequest, reply: FastifyReply) => {
    let store = limitStores.get(storeKey);
    if (!store) {
      store = new Map();
      limitStores.set(storeKey, store);
    }

    const key = getClientIp(req);
    const now = Date.now();
    if (store.size >= PRUNE_THRESHOLD) pruneExpired(store, now);

    const currentWindowMs = resolveEnvInt(options.envVarWindowMs, options.windowMs);
    const currentMax = resolveEnvInt(options.envVarMax, options.max);

    const record = store.get(key);
    if (!record || now >= record.resetAt) {
      store.set(key, { count: 1, resetAt: now + currentWindowMs });
      return;
    }

    record.count++;
    if (record.count > currentMax) {
      const retryAfter = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      reply.header('Retry-After', retryAfter);
      return reply.status(429).send({
        statusCode: 429,
        error: 'Too Many Requests',
        message: options.message || 'Rate limit exceeded. Please wait a moment and try again.',
      });
    }
  };
}
