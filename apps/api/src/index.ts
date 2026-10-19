import dotenv from 'dotenv';
dotenv.config();

import { buildApp } from './app.js';

const port = Number(process.env.PORT) || 3001;
const host = '0.0.0.0'; // Target Cloud Run requirements

const app = buildApp();

async function start() {
  try {
    await app.listen({ port, host });
    app.log.info(`🚀 Orb Fastify API service listening on http://${host}:${port}`);
    app.log.info(
      `API Mode: ${process.env.API_MODE || 'stub'}, KYC Mode: ${process.env.KYC_MODE || 'stub'}`,
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
