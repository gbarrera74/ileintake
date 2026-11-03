#!/usr/bin/env node
// Pre-generates the resized images for the main pages after a deploy.
//
// Each deploy starts with an empty Next.js image cache, so the first visitor to
// see each photo waits while the small server resizes it. Running this right
// after `deploy-ile` does that work up front.
//
//   node scripts/warm-images.mjs                 # https://irishlifeexperience.com
//   node scripts/warm-images.mjs https://staging.example.com

const BASE = (process.argv[2] || 'https://irishlifeexperience.com').replace(/\/$/, '')
const PAGES = [
  '/', '/login/', '/programs/', '/students/', '/students/classes/', '/students/workshops/', '/students/tours/',
  '/parents/', '/parents/faq/', '/parents/accommodations/', '/parents/travel/',
  '/about-us/', '/meet-the-team/', '/alumni/', '/testimonials/', '/gallery/', '/contact/', '/apply/', '/blog/',
]
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (ILE image warm-up)', Accept: 'image/webp,*/*' }
const CONCURRENCY = 3 // the server is small; don't swamp it

const decode = (s) => s.replace(/&amp;/g, '&')

const urls = new Set()
for (const page of PAGES) {
  const res = await fetch(BASE + page, { headers: { ...HEADERS, Accept: 'text/html' } })
  if (!res.ok) { console.warn(`skip ${page}: HTTP ${res.status}`); continue }
  const html = await res.text()
  for (const [, srcset] of html.matchAll(/srcSet="([^"]+)"/g)) {
    for (const part of srcset.split(', ')) {
      const u = decode(part.split(' ')[0])
      if (u.includes('/_next/image')) urls.add(u.startsWith('/') ? BASE + u : u)
    }
  }
}

const list = [...urls]
const tally = {}
let i = 0
const t0 = Date.now()
await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
  while (i < list.length) {
    const u = list[i++]
    try {
      const r = await fetch(u, { headers: HEADERS })
      await r.arrayBuffer()
      const k = r.ok ? (r.headers.get('x-nextjs-cache') || 'ok') : `HTTP ${r.status}`
      tally[k] = (tally[k] || 0) + 1
    } catch {
      tally.error = (tally.error || 0) + 1
    }
  }
}))
console.log(`${list.length} images warmed in ${Math.round((Date.now() - t0) / 1000)}s`, tally)
