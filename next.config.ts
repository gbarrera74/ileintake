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

const nextConfig: NextConfig = {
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
