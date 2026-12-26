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
      // SendGrid rejects an empty attachments array ("must have at least one attachment"),
      // so omit the field entirely when there is nothing to attach.
      attachments: msg.attachments?.length ? msg.attachments.map((a) => ({ filename: a.filename, type: a.type, content: a.content.toString('base64'), disposition: 'attachment' })) : undefined,
      tracking_settings: { click_tracking: { enable: false, enable_text: false } }, // keep sign-in links untouched
    }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`sendgrid ${res.status} ${(await res.text()).slice(0, 200)}`)
  return 'sent'
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function sendLoginCode(to: string, code: string) {
  const text = [
    'Hello from the Irish Life Experience!',
    '',
    `Your sign-in code is: ${code}`,
    '',
    'Enter it on the login page to open your family dashboard. It works once and expires in 15 minutes.',
    '',
    "If you didn't ask for this, you can ignore this e-mail.",
    '',
    '-The ILE Team · 855-IRISH-LIFE · info@irishlifeexperience.com',
  ].join('\n')
  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#eef2ec;font-family:Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;"><tr><td style="padding:28px 32px;color:#1f2a22;font-size:15px;line-height:1.6;">
  <div style="color:#07583D;font-size:12px;letter-spacing:3px;font-weight:700;">IRISH LIFE EXPERIENCE</div>
  <p style="margin:14px 0 6px;">Your sign-in code is:</p>
  <div style="font-size:34px;font-weight:700;letter-spacing:8px;color:#07583D;margin:0 0 14px;">${code}</div>
  <p style="margin:0 0 12px;">Enter it on the login page to open your family dashboard. It works once and expires in 15 minutes.</p>
  <p style="margin:0;font-size:13px;color:#5b675e;">If you didn&rsquo;t ask for this, you can ignore this e-mail. Questions? Call 855-IRISH-LIFE.</p>
</td></tr></table></body></html>`
  return sendEmail({ to, subject: 'Your ILE sign-in code', text, html })
}

/** Staff: the one-time link for creating or resetting a password. */
export function sendStaffPasswordEmail(to: string, link: string, opts: { invite: boolean; days?: number; invitedBy?: string }) {
  const expires = opts.days ? `${opts.days} days` : '1 hour'
  const lead = opts.invite
    ? `${opts.invitedBy ? `${opts.invitedBy} added you` : 'You have been added'} to the ILE Staff dashboard. Use the link below to create your password.`
    : 'Use the link below to create or reset your ILE Staff dashboard password.'
  const text = [lead, `The link works once and expires in ${expires}.`, '', link, '', 'Then sign in with your e-mail and password at portal.irishlifeexperience.com/login/?as=staff', '', "If you weren't expecting this, you can ignore this e-mail."].join('\n')
  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#eef2ec;font-family:Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;"><tr><td style="padding:28px 32px;color:#1f2a22;font-size:15px;line-height:1.6;">
  <div style="color:#07583D;font-size:12px;letter-spacing:3px;font-weight:700;">ILE STAFF DASHBOARD</div>
  <p style="margin:14px 0 12px;">${esc(lead)} It works once and expires in ${expires}.</p>
  <div style="margin:18px 0;"><a href="${esc(link)}" style="display:inline-block;background:#07583D;color:#fff;font-weight:700;font-size:16px;text-decoration:none;padding:13px 24px;border-radius:999px;">${opts.invite ? 'Create your password' : 'Set your password'}</a></div>
  <p style="margin:0;font-size:13px;color:#5b675e;">If you weren&rsquo;t expecting this, you can ignore this e-mail.</p>
</td></tr></table></body></html>`
  return sendEmail({ to, subject: opts.invite ? 'Create your ILE Staff dashboard password' : 'Your ILE Staff dashboard password link', text, html })
}
