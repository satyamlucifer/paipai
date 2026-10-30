import type { NextConfig } from 'next';
// In production the tracker has its own address (NEXT_PUBLIC_APP_URL, e.g. https://paipai-web.vercel.app) and the same
// deployment serves the landing page everywhere else. Unset locally and in tests, so /app works on any host there.
const app=process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL):null;
const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ['node:sqlite'],
  async rewrites() {
    // beforeFiles: / is also the landing page, and a plain list would only apply after pages are matched.
    return {beforeFiles:app?[{source:'/',has:[{type:'host' as const,value:app.host}],destination:'/app'}]:[],afterFiles:[],fallback:[]};
  },
  async redirects() {
    // Sign-in cookies and Google's callback belong to the app's address, so the tracker on any other host goes there.
    return app?[{source:'/app',missing:[{type:'host' as const,value:app.host}],destination:app.origin,permanent:false}]:[];
  },
  // Landing screenshots are served at quality 90 so the app's small text stays crisp (Next 16 needs the list).
  images: {qualities: [75, 90]},
  async headers() {
    return [{source: '/:path*', headers: [
      {key: 'X-Content-Type-Options', value: 'nosniff'},
      {key: 'X-Frame-Options', value: 'DENY'},
      {key: 'Referrer-Policy', value: 'no-referrer'},
      {key: 'Cache-Control', value: 'no-store'},
    ]},{source: '/sw.js', headers: [
      {key: 'Content-Type', value: 'application/javascript; charset=utf-8'},
      {key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'"},
    ]}];
  },
};
export default config;
