// Plain JavaScript so that `next start` needs no TypeScript in the production image
/* global process */
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const isProd = process.env.NODE_ENV === 'production';
const rawApiOrigin = process.env.API_ORIGIN;

if (isProd && !rawApiOrigin) {
  throw new Error(
    'Missing required environment variable API_ORIGIN in production. ' +
      'Next.js rewrites require API_ORIGIN (e.g. "https://api.orb.ng") ' +
      'to proxy first-party /api/* requests to the Fastify API backend. ' +
      'Please set API_ORIGIN in your production environment configuration.',
  );
}

const apiOrigin =
  rawApiOrigin ||
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3001';

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@orb/shared', '@orb/config'],
  outputFileTracingRoot: path.resolve(__dirname, '../../'),
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Pages only: /api responses keep the stricter headers the API sets
        source: '/((?!api/).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Applicant links carry their token in the address
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiOrigin.replace(/\/+$/, '')}/:path*`,
      },
    ];
  },
};

export default nextConfig;
