import type { NextConfig } from 'next';
const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ['node:sqlite'],
  async rewrites() {
    return [{source:'/',has:[{type:'host' as const,value:'paipai-web.vercel.app'}],destination:'/app'}];
  },
  async headers() {
    return [{source: '/:path*', headers: [
      {key: 'X-Content-Type-Options', value: 'nosniff'},
      {key: 'X-Frame-Options', value: 'DENY'},
      {key: 'Referrer-Policy', value: 'no-referrer'},
      {key: 'Cache-Control', value: 'no-store'},
    ]}];
  },
};
export default config;
