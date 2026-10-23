import type { FastifyPluginAsync } from 'fastify';
import { DEFAULT_GEMINI_MODEL } from '../extraction/gemini.js';
import { getObjectStorage } from '../providers/storage.js';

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
      storage: getObjectStorage().mode,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      geminiModel: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      storageConfigured: Boolean(process.env.STORAGE_BUCKET),
      kycConfigured: Boolean(process.env.KYC_API_BASE_URL && process.env.KYC_API_KEY),
    };
  });
};
