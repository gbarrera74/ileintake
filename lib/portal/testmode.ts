import { IS_PRODUCTION } from '@/lib/seo/site'

// PORTAL_TEST_MODE=1 is for the private test site only. It shows sign-in codes
// and password links on screen instead of emailing them, puts a "test site" banner on every
// dashboard page, and lets staff load sample families. It can never switch on
// for the real irishlifeexperience.com, even if the variable is set there.
export const testMode = () => process.env.PORTAL_TEST_MODE === '1' && !IS_PRODUCTION
