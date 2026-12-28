import path from 'node:path';
import type { NextConfig } from 'next';

const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const config: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: path.join(__dirname, '../..') },
  // An invite address is a key, so it is never passed on to another page as the referrer.
  headers: async () => [{ source: '/:path*', headers }, { source: '/join/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] }],
  rewrites: async () => [{ source: '/sample', destination: '/sample.html' }],
};
export default config;
