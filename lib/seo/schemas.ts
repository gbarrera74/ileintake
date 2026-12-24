import { SITE_URL } from './site'

export const SITE = {
  url: SITE_URL,
  name: 'The Irish Life Experience',
  shortName: 'Irish Life Experience',
  phone: '+1-855-474-7454',
  phoneDisplay: '855-IRISH-LIFE',
  email: 'info@irishlifeexperience.com',
  /** Taryn's Google Calendar appointment schedule: embedded on /contact/, linked from the
   *  hero Request Information form and the thank-you page. Empty hides it everywhere. */
  consultationUrl: 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ0KEONfe_Wm0nMSIRAUTkrLJMA3cDXPszAV7b832K18CeLyNqEYTqhN-GYKNLs3egpTztptMSzr',
  address: {
    street: '1 Central Street, Suite 205',
    city: 'Middleton',
    region: 'MA',
    postalCode: '01949',
    country: 'US',
  },
  social: {
    facebook: 'https://www.facebook.com/ILEFans/',
    instagram: 'https://www.instagram.com/irish_life_experience/',
  },
}

export function organization(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE.url}/#organization`,
    name: SITE.name,
    alternateName: 'ILE',
    url: SITE.url,
    logo: `${SITE.url}/images/ile-logo.png`,
    email: SITE.email,
    telephone: SITE.phone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.address.street,
      addressLocality: SITE.address.city,
      addressRegion: SITE.address.region,
      postalCode: SITE.address.postalCode,
      addressCountry: SITE.address.country,
    },
    sameAs: [SITE.social.facebook, SITE.social.instagram],
  }
}

export function website(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE.url}/#website`,
    url: SITE.url,
    name: SITE.name,
    publisher: { '@id': `${SITE.url}/#organization` },
  }
}

// FAQPage — takes {q, a} pairs, emits schema.org/FAQPage.
export function faqPage(items: { q: string; a: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

// BreadcrumbList — takes ordered [{name, path}] where path is site-relative.
// Home is always the first crumb; caller passes only the deeper crumbs.
export function breadcrumb(crumbs: { name: string; path: string }[]): Record<string, unknown> {
  const list = [{ name: 'Home', path: '/' }, ...crumbs].map((c, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: c.name,
    item: `${SITE.url}${c.path}`,
  }))
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: list,
  }
}

// The flagship program as a schema.org Course + Offer. Two offer tiers
// mirror the early-bird / regular pricing so rich results can render both.
export function programCourse(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': ['Course', 'EducationalOccupationalProgram'],
    '@id': `${SITE.url}/programs/#course`,
    name: 'Irish Life Experience — 25-Day Summer Program',
    description:
      'A 25-day all-inclusive summer study-abroad program in Ireland for North American high school students, based in Waterford, Dublin, Killarney, and Galway. Includes round-trip airfare from Logan (BOS), room and board, tuition, group tours, transportation, and activities.',
    url: `${SITE.url}/programs/`,
    provider: { '@id': `${SITE.url}/#organization` },
    inLanguage: 'en',
    audience: {
      '@type': 'EducationalAudience',
      educationalRole: 'student',
    },
    // NOTE: deliberately no `educationalCredentialAwarded` — ILE does not award a
    // certificate. Per their High School Credit page, the student's own school
    // decides on credit; ILE only supplies a letter summarizing participation.
    timeRequired: 'P25D',
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'onsite',
      location: {
        '@type': 'Place',
        name: 'Waterford · Dublin · Killarney · Galway, Ireland',
        address: { '@type': 'PostalAddress', addressCountry: 'IE' },
      },
      inLanguage: 'en',
    },
    offers: [
      {
        '@type': 'Offer',
        name: 'Early-bird tuition (apply and pay before Jan 1)',
        price: '6050',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
        url: `${SITE.url}/apply/`,
        category: 'Early bird',
      },
      {
        '@type': 'Offer',
        name: 'Standard tuition',
        price: '6550',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
        url: `${SITE.url}/apply/`,
      },
    ],
  }
}
