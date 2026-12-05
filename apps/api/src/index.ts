import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { buildApp } from './app.js';
import { getObjectStorage } from './providers/storage.js';
import { assertStaffAuthConfigured, getSessionSecret } from './auth/session.js';
import { loadApplications } from './routes/applications.js';
import { loadRevokedSessions } from './auth/revocation.js';

const port = Number(process.env.PORT) || 3001;
const host = '0.0.0.0'; // Target Cloud Run requirements

const app = buildApp();

async function start() {
  try {
    assertStaffAuthConfigured();
    getSessionSecret(); // throws in production when no private secret is configured
    if (process.env.API_MODE === 'live' && !process.env.GEMINI_API_KEY?.trim()) {
      // Otherwise every upload would just tell the applicant to retake the photo
      throw new Error('API_MODE=live requires GEMINI_API_KEY');
    }
    await loadRevokedSessions();
    const restored = await loadApplications();
    await app.listen({ port, host });
    app.log.info(`🚀 Orb Fastify API service listening on http://${host}:${port}`);

    const apiMode = process.env.API_MODE || 'stub';
    const kycMode = process.env.KYC_MODE || 'stub';
    const storage = getObjectStorage();

    app.log.info(`API Mode: ${apiMode}, KYC Mode: ${kycMode}, Storage: ${storage.mode}`);
    app.log.info(`Restored ${restored} saved application(s)`);

    // Loud warning if API is running in stub mode
    if (apiMode === 'stub') {
      console.warn('\n' + '='.repeat(70));
      console.warn('⚠️  LOUD STARTUP WARNING: RUNNING IN STUB MODE!');
      console.warn('⚠️  The API is currently running with API_MODE=stub.');
      console.warn('⚠️  Document extractions and verification checks will use fixed stubs.');
      console.warn('⚠️  Set API_MODE=live and GEMINI_API_KEY in .env for live AI extractions.');
      console.warn('='.repeat(70) + '\n');
    }

    // Loud warning if storage persistence is in-memory
    if (storage.mode === 'memory') {
      console.warn('\n' + '='.repeat(70));
      console.warn('⚠️  PERSISTENCE WARNING: STORAGE IS SET TO "MEMORY"!');
      console.warn('⚠️  All uploaded files and documents will disappear on server restart.');
      console.warn('⚠️  Configure STORAGE_BUCKET and Google Cloud Storage for persistent storage.');
      console.warn('='.repeat(70) + '\n');
    }
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
