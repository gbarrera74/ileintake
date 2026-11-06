import type { NextConfig } from "next";
import legacy from "./content/redirects.json";

// Old irishlifeexperience.com URLs with no page of their own on the new site.
// skipTrailingSlashRedirect is on, so match each path with and without its slash.
const legacyRedirects = [
  ...Object.entries(legacy.retiredPosts).map(([slug, to]) => [`/blog/${slug}/`, to]),
  ...Object.entries(legacy.paths),
].flatMap(([from, to]) => {
  const bare = from.replace(/\/$/, "");
  return [bare, `${bare}/`].map((source) => ({ source, destination: to, permanent: true }));
});

// Security headers. The family dashboard (login, portal, staff) gets the strictest set: it can't be put in a
// frame, can't be pointed at another site's forms, and sends no referrer to other sites. The stricter
// script/connect policy is report-only for now: watch the browser console on the test site, then
// move it into Content-Security-Policy once nothing legitimate is flagged.
const isProd = process.env.NODE_ENV === 'production'
const everywhere = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
  ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
]
const dashboard = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" },
  {
    key: 'Content-Security-Policy-Report-Only',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://js.stripe.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.stripe.com",
      "font-src 'self' data:",
      "frame-src https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com",
      "connect-src 'self' https://api.stripe.com https://checkout.stripe.com https://*.stripe.com",
    ].join('; '),
  },
  { key: 'Cache-Control', value: 'private, no-store' },
]

const nextConfig: NextConfig = {
  serverExternalPackages: ['mysql2'],
  async redirects() {
    return legacyRedirects;
  },
  trailingSlash: true,
  skipTrailingSlashRedirect: true, // keeps /_next/image reachable without a redirect
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'irishlifeexperience.com', pathname: '/wp-content/uploads/**' },
    ],
    // WebP only: AVIF is ~5x slower to encode on the small production server
    // (1–4 s per image on a cold cache vs ~0.3 s), for only slightly smaller files.
    formats: ['image/webp'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: everywhere },
      ...['/login', '/portal', '/staff'].flatMap((base) => [
        { source: base, headers: dashboard },
        { source: `${base}/:path*`, headers: dashboard },
      ]),
      {
        // Migrated media is content-stable (new images get new filenames),
        // so cache aggressively. Version the filename (foo-v2.webp) when
        // replacing an existing image, or returning visitors keep the old one.
        source: '/wp-images/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
};

export default nextConfig;
