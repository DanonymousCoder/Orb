import type { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', async () => {
    return {
      status: 'ok',
      service: 'orb-api',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      apiMode: process.env.API_MODE || 'stub',
      kycMode: process.env.KYC_MODE || 'stub',
      extraction: process.env.API_MODE === 'live' ? 'gemini' : 'stub',
      storage: process.env.API_MODE === 'live' ? 'gcs' : 'memory',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      storageConfigured: Boolean(process.env.STORAGE_BUCKET),
      kycConfigured: Boolean(process.env.KYC_API_BASE_URL && process.env.KYC_API_KEY),
    };
  });
};
