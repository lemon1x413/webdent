import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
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

export default nextConfig;
