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
    };
  });
};
