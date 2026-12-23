// Pages that must stay out of search results. Most need an account; a few are test or payment-return pages.
const NOINDEX_PATHS = [
  '/api/:path*',
  '/admin/:path*',
  '/hmsi-control',
  '/dashboard',
  '/worker-dashboard',
  '/worker-room',
  '/volunteer-room',
  '/member-room',
  '/portal/:path*',
  '/portal-activate',
  '/onboarding',
  '/projects',
  '/login',
  '/signup',
  '/member-login',
  '/forgot-password',
  '/reset-password',
  '/setup-password',
  '/fundraise/create',
  '/school/certificates',
  '/school/certificates/complete',
  '/sponsor/:path*',
  '/outreach/:path*',
  '/gtm-preview',
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      ...NOINDEX_PATHS.map((source) => ({ source, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })),
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
};

export default nextConfig;
