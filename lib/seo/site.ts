// Single source of truth for "what origin is this deployment, and is it the
// real production site?" Everything that emits canonical URLs, robots rules, or
// indexing metadata must read from here.
//
// Resolution order:
//   1. SITE_URL          — explicit override (local preview, tunnels, staging)
//   2. VERCEL_URL        — set automatically on every Vercel deployment
//   3. production domain — the real site
//
// IMPORTANT: only the exact production origins below are treated as indexable.
// Any preview, tunnel, or staging deploy therefore ships `noindex, nofollow`
// plus a `Disallow: /` robots.txt, so it can never compete in search with the
// client's real site. Do not "simplify" this by defaulting to the production
// domain — that was the original bug this file exists to prevent.

const PRODUCTION_ORIGINS = new Set([
  'https://irishlifeexperience.com',
  'https://www.irishlifeexperience.com',
])

function resolve(): string {
  const explicit = process.env.SITE_URL
  if (explicit) return explicit.replace(/\/$/, '')

  // Vercel provides the host without a protocol, e.g. "ile-abc123.vercel.app"
  const vercel = process.env.VERCEL_URL
  if (vercel) return `https://${vercel}`.replace(/\/$/, '')

  return 'https://irishlifeexperience.com'
}

export const SITE_URL = resolve()
export const IS_PRODUCTION = PRODUCTION_ORIGINS.has(SITE_URL)

// The dashboard (/login, /portal, /staff) has its own address on the real site.
// Everywhere else (test sites, local) it stays on the deployment's own address.
// PORTAL_URL overrides it, for trying the two-address setup locally.
export const PORTAL_ORIGIN = process.env.PORTAL_URL?.replace(/\/$/, '') || (IS_PRODUCTION ? 'https://portal.irishlifeexperience.com' : SITE_URL)
