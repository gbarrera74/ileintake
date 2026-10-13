# Family dashboard (/portal)

Enrolled families sign in at **/portal/** (the site's "Login" button) to see
their student's trip: countdown to departure, payments and balance, a
"before you go" checklist, flights, upcoming dates, itinerary, packing list and
contacts. Staff manage everything at **/portal/admin/**.

## How it works

- **Sign-in:** passwordless. A parent, guardian or student enters their email
  and gets a one-time link (valid 30 minutes); the session then lasts 30 days.
  Only emails on an enrollment (or staff emails) can sign in.
- **Who sees what:** guardians see everything, including payments. A student
  signing in with their own email sees the trip but not the money.
- **Payments:** staff record checks and transfers on the student's admin page.
  Card payments go through Stripe Checkout and are recorded automatically.
- **Forms & documents:** staff upload blank ILE forms (Admin → Edit trip →
  Blank ILE forms). Families download them, fill them in and upload them back,
  plus a passport photo page, a photo of the student and proof of insurance.
  Files are PDFs or photos up to 10 MB, checked by content (not just name),
  stored in `PORTAL_DATA_DIR/uploads/` with owner-only permissions, and served
  only to that student's family and staff — never from a public URL.
- **Medical & travel info:** allergies, medications, conditions, diet, doctor,
  insurance, emergency contacts, passport name/expiry (warns if it expires
  within six months of the return date) and treatment consent.
- **Data:** a single JSON file (`portal.json`, with a `.bak` of the previous
  version) in `PORTAL_DATA_DIR`. No database to install.

## Server setup (once)

Set these environment variables for the `ile` app, then deploy:

| Variable | What it is |
|---|---|
| `PORTAL_SECRET` | A long random string that signs sign-in cookies. Generate with `openssl rand -base64 48`. **Required.** |
| `PORTAL_ADMINS` | Comma-separated staff emails allowed into /portal/admin/, e.g. `taryn@irishlifeexperience.com,gerardo@…` |
| `PORTAL_DATA_DIR` | A folder **outside** the app directory, writable only by the `ile` user (`chmod 700`), e.g. `/var/www/webroot/ile/portal-data`. Back it up — it holds payment records, medical details and passport copies of minors, so keep backups encrypted and access limited. |
| `SENDGRID_API_KEY` | Already used by the application form; sign-in emails use it too. |
| `STRIPE_SECRET_KEY` | Optional. `sk_live_…` to turn on "Pay online". Leave unset to hide it. |
| `STRIPE_WEBHOOK_SECRET` | With Stripe: in the Stripe dashboard add a webhook to `https://irishlifeexperience.com/api/stripe/webhook/` for `checkout.session.completed`, and paste its `whsec_…` here. |

## Each year

1. Sign in with a staff email and open **Admin → Edit trip** to update dates,
   flights, itinerary, packing list, important dates and contacts.
2. Add each accepted student (**Admin → Add a student**) with their guardians'
   emails. The payment schedule and checklist fill in automatically.
3. Tell families to sign in at irishlifeexperience.com → Login.
