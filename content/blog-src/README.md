# ILE blog deployment package — irishlifeexperience.com/blog/

15 posts, one Markdown file each, in `posts/`. Publish in `manifest.csv` order (sorted by publish_date).

## Each file contains
- YAML front matter: title (title tag), h1, slug, description (meta), date, lastmod, author, topic, canonical, keywords, ogImage, draft, relatedHub, notes
- The body in Markdown with inline HTML for the fact box (`<aside class="ile-factbox">`) and three CTAs (`<div class="ile-cta">`)
- Two JSON-LD blocks at the end: Article (+EducationEvent) and FAQPage — the site template must emit them in `<head>` or at the end of `<body>`

## Before the first post goes live (Oct 14)
1. Fix the site-wide canonical/OG bug: every post must self-canonical to `https://irishlifeexperience.com/blog/<slug>/` and set `og:url` to the post, not the home page.
2. Create the blog topic **For Parents** (`/blog/topic/for-parents/`) and rename **Holidays & Gift Ideas → Gifts & Heritage** (301 the old topic URL).
3. Add `cta.css` to the global stylesheet.
4. Add a per-post OG image at `/images/blog/<slug>.jpg` (1200×630, a real group photo) or change `ogImage` in the front matter.
5. Add a `relatedHub` footer line to the post template so the 119 archive posts link to post #1.

## CTAs
Lead-magnet CTAs (Parent Guide, cost worksheet, packing list, recommendation brief, itinerary, gift certificate) currently link to `/contact/`.
When each HubSpot form exists, replace that `href` with the form URL — the `data-cta` attribute on the div tells you which one.
Internal CTA links must NOT carry utm_ parameters (they restart the GA session and make Semrush see duplicate pages). Instead each CTA link gets `data-track="<slug>:<top|mid|end>"`; `components/TrackingScripts.tsx` sends a GA4 `blog_cta_click` event (campaign, position, link) when one is clicked.

## Per-post holds (also in manifest.csv → pre_publish_notes)
- #10 Itinerary: HOLD until Taryn confirms the day order. If not confirmed by Oct 28, publish #6 that day and run #10 on Nov 11.
- #4 Comparison: verify every competitor row on their current sites the week of Oct 23; fill in "Compared on [DATE]".
- #6 and #13: replace author "ILE Alumni Counselor" with the real alum's name after sign-off.
- #9: confirm the recommendation submission route and update the email template.
- #1, #4, #8: Taryn to confirm the school-credit wording.
- #14 and #15 are templates (draft: true) — fill every [bracket] before publishing.

## Refresh cadence
Posts #1–#4: review every Oct 1 and Jan 5 (price, dates, deadline strip, lastmod).
