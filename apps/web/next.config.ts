import type { NextConfig } from 'next';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  transpilePackages: ['@orb/shared'],
  outputFileTracingRoot: path.resolve(__dirname, '../../'),
};

export default nextConfig;
