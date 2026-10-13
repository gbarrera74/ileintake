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

## Management dashboard

Staff whose emails are in `PORTAL_ADMINS` sign in the same way as families
(Login → email → link) and land on **/portal/admin/**:

- **Students:** totals (collected, outstanding, past due, due in the next 30
  days, documents and medical forms received), filters (past due, balance
  owing, paid in full, missing documents, missing medical info, medical
  alerts), search, and one row per student with payments, next installment,
  missing documents and medical alerts (allergies, medication, conditions,
  passport expiring too soon).
- **Payments:** every payment received, totals by method and by month, and
  every installment still to come with how many days until (or past) due.
- **Trip, forms & itinerary:** blank forms, dates, flights, itinerary, packing
  list, contacts and the announcement banner.
- **Access log:** who opened which student record or document, who uploaded
  what, and every spreadsheet download.
- **Downloads (CSV):** student list (money + status), payments, and a travel
  roster (passport, allergies, medications, emergency contacts) for the staff
  on the trip.

## Security

- **Where it lives:** on ILE's own server (104.131.166.16), in `PORTAL_DATA_DIR`,
  a folder outside the website files that only the `ile` user can read
  (`chmod 700`). Nothing is stored with a third party except card payments,
  which Stripe handles (card numbers never touch ILE's server).
- **Encrypted at rest:** the data file and every uploaded document are
  encrypted with AES-256-GCM using `PORTAL_ENCRYPTION_KEY`. A copy of the folder
  or a backup is unreadable without the key. Keep the key in the office password
  manager as well as on the server: **losing it means losing the data.**
- **Encrypted in transit:** HTTPS via Cloudflare, as for the rest of the site.
- **Access:** passwordless sign-in links (single use, 30 minutes); signed,
  HTTP-only session cookies (30 days). Families see only their own student;
  students don't see payments; only `PORTAL_ADMINS` reach the management area.
  Documents are served only after that check — there are no public file URLs.
- **Uploads:** PDFs and photos only (checked by file content), 10 MB maximum.
- **Audit trail:** see the Access log above.
- **Backups:** back up `PORTAL_DATA_DIR` nightly (it is already encrypted), e.g.
  DigitalOcean droplet backups or an rsync to storage the office controls.
  Test a restore once before the season starts.
- **Who can reach the raw files:** anyone with root on the server. Keep root
  access to the people who need it (currently Edwin).

## Going live — checklist

1. **Edwin (server, ~30 minutes):**
   - Create the data folder: `sudo mkdir -p /var/www/webroot/ile/portal-data && sudo chown ile: /var/www/webroot/ile/portal-data && sudo chmod 700 /var/www/webroot/ile/portal-data`
   - Add the environment variables below to the `ile` pm2 app and restart it.
   - Set up nightly backups of the data folder.
2. **Merge the pull request** and run `deploy-ile`, then `node scripts/warm-images.mjs`.
3. **Staff:** sign in with an admin email, open *Trip, forms & itinerary*, upload
   the blank ILE forms and fill in the itinerary, flights and contacts.
4. **Add students** as they're accepted (or send the office a spreadsheet to import).
5. **Test with one real family** (or a staff member's own email as a pretend
   parent), then email all families: "Sign in at irishlifeexperience.com → Login."
6. **Update the privacy policy** to cover the medical, passport and photo
   information collected, who can see it and how long it's kept.

## Server setup (once)

Set these environment variables for the `ile` app, then deploy:

| Variable | What it is |
|---|---|
| `PORTAL_SECRET` | A long random string that signs sign-in cookies. Generate with `openssl rand -base64 48`. **Required.** |
| `PORTAL_ADMINS` | Comma-separated staff emails allowed into /portal/admin/, e.g. `taryn@irishlifeexperience.com,gerardo@…` |
| `PORTAL_DATA_DIR` | A folder **outside** the app directory, writable only by the `ile` user (`chmod 700`), e.g. `/var/www/webroot/ile/portal-data`. Back it up — it holds payment records, medical details and passport copies of minors, so keep backups encrypted and access limited. |
| `PORTAL_ENCRYPTION_KEY` | Encrypts the data and uploads. Generate once with `openssl rand -base64 32`. **Required. Save a copy in the office password manager — without it the data can't be read.** |
| `SENDGRID_API_KEY` | Already used by the application form; sign-in emails use it too. |
| `STRIPE_SECRET_KEY` | Optional. `sk_live_…` to turn on "Pay online". Leave unset to hide it. |
| `STRIPE_WEBHOOK_SECRET` | With Stripe: in the Stripe dashboard add a webhook to `https://irishlifeexperience.com/api/stripe/webhook/` for `checkout.session.completed`, and paste its `whsec_…` here. |

## Each year

1. Sign in with a staff email and open **Admin → Edit trip** to update dates,
   flights, itinerary, packing list, important dates and contacts.
2. Add each accepted student (**Admin → Add a student**) with their guardians'
   emails. The payment schedule and checklist fill in automatically.
3. Tell families to sign in at irishlifeexperience.com → Login.
