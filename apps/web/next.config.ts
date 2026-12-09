import path from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {
  // The Docker image runs .next/standalone; the root is the monorepo, where node_modules live.
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // The token in the address must not leak to other sites through the Referer header.
  async headers() {
    return [
      { source: '/reset-password', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/cancel-deletion', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
    ];
  },
  // In development the API runs separately; in production nginx serves both on one origin.
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.API_URL ?? 'http://localhost:3001'}/api/:path*`,
      },
    ];
  },
};

export default createNextIntlPlugin()(nextConfig);
