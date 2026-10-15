import 'server-only'

// Portal emails go out through the same SendGrid account as /api/apply.
// Without a key in development, they're printed to the server console.

const SG_KEY = process.env.SENDGRID_API_KEY
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'

export type Attachment = { filename: string; type: string; content: Buffer }

export async function sendEmail(msg: { to: string; subject: string; text: string; html?: string; attachments?: Attachment[] }): Promise<'sent' | 'logged'> {
  if (!SG_KEY) {
    if (process.env.NODE_ENV === 'production') throw new Error('SENDGRID_API_KEY is not set')
    console.log(`[portal] email to ${msg.to}: ${msg.subject}\n${msg.text}`)
    return 'logged'
  }

  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${SG_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: msg.to }] }],
      from: { email: FROM, name: 'Irish Life Experience' },
      reply_to: { email: 'info@irishlifeexperience.com', name: 'Irish Life Experience' },
      subject: msg.subject,
      content: [{ type: 'text/plain', value: msg.text }, ...(msg.html ? [{ type: 'text/html', value: msg.html }] : [])],
      attachments: msg.attachments?.map((a) => ({ filename: a.filename, type: a.type, content: a.content.toString('base64'), disposition: 'attachment' })),
      tracking_settings: { click_tracking: { enable: false, enable_text: false } }, // keep sign-in links untouched
    }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`sendgrid ${res.status} ${(await res.text()).slice(0, 200)}`)
  return 'sent'
}

export function sendLoginEmail(to: string, link: string) {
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
  return sendEmail({ to, subject: 'Your ILE family dashboard sign-in link', text })
}
