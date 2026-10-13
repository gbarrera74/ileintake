import 'server-only'

// Sign-in emails go out through the same SendGrid account as /api/apply.
// Without a key in development, the link is printed to the server console.

const SG_KEY = process.env.SENDGRID_API_KEY
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'

export async function sendLoginEmail(to: string, link: string): Promise<'sent' | 'logged'> {
  const text = [
    'Hello from the Irish Life Experience!',
    '',
    'Use the link below to open your family dashboard. It works once and expires in 30 minutes.',
    '',
    link,
    '',
    "If you didn't ask for this, you can ignore this email.",
    '',
    '— The ILE Team · 855-IRISH-LIFE · info@irishlifeexperience.com',
  ].join('\n')

  if (!SG_KEY) {
    if (process.env.NODE_ENV === 'production') throw new Error('SENDGRID_API_KEY is not set')
    console.log(`[portal] sign-in link for ${to}: ${link}`)
    return 'logged'
  }

  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${SG_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: FROM, name: 'Irish Life Experience' },
      subject: 'Your ILE family dashboard sign-in link',
      content: [{ type: 'text/plain', value: text }],
      tracking_settings: { click_tracking: { enable: false, enable_text: false } }, // keep the link untouched
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`sendgrid ${res.status} ${(await res.text()).slice(0, 200)}`)
  return 'sent'
}
