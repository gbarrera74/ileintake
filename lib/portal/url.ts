import { PORTAL_ORIGIN } from '@/lib/seo/site'

/** Absolute URL for redirects. In production use the public dashboard address, since behind
 *  the Apache proxy the request URL can carry the internal host (127.0.0.1:3002). */
export function portalUrl(path: string, reqUrl: string) {
  return new URL(path, process.env.NODE_ENV === 'production' ? PORTAL_ORIGIN : reqUrl)
}
