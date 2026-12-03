/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  experimental: {
    serverActions: {
      allowedOrigins: ['localhost:*'],
    },
  },
  async rewrites() {
    return [
      {
        source: '/visual-editor/:path*',
        destination: '/:path*',
      },
    ];
  },
  webpack: (config, { isServer }) => {
    // Permitir importar módulos del proyecto del usuario
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      os: false,
    };
    return config;
  },
};

module.exports = nextConfig;