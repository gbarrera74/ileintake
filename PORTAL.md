# Family dashboard (/portal) and staff management (/staff)

Everyone signs in at **portal.irishlifeexperience.com** (the site's **Login** button goes there). Families enter their email and
get a 6-digit code. Staff click the small **clover** in the bottom-right corner of the sign-in card (or
bookmark **portal.irishlifeexperience.com/login/?as=staff**) and use their email and password. Everyone gets the same neutral
message, so the page can't be used to find out who is staff or enrolled. The two areas keep separate sessions:

| | Address | Who | Sign-in |
|---|---|---|---|
| **Family dashboard** | portal.irishlifeexperience.com/portal/ | Parents, guardians and students on an enrollment | /login/ |
| **Staff management** | portal.irishlifeexperience.com/staff/ | Emails in `PORTAL_ADMINS` or on **Staff logins** | /login/ → clover, or /login/?as=staff |

A family session can't open staff pages and a staff session can't open family
pages. Staff see a family's dashboard read-only via **Family view** on each
student. Staff sessions last 12 hours; family sessions 30 days.

## The ILE Portal app

The portal installs as an app (a Progressive Web App): an **ILE Portal** icon on the phone or computer that opens full screen, with the marketing menu and footer hidden. No app store is involved, and updates arrive with each deploy. A slim bar on the dashboards offers it: a button on Android and on desktop Chrome and Edge, instructions on iPhones. It's defined by `public/portal.webmanifest` and `lib/portal/appMeta.ts`. There's deliberately no offline storage, since these pages hold medical and payment details.

## How it works

- **Family sign-in:** no password. A parent, guardian or student enters their email
  and gets a 6-digit code (valid 15 minutes, one use, 5 tries, newest code only); the
  session then lasts 30 days. Only emails on an accepted enrollment get a code. The
  welcome, reminder and scheduled emails also carry a one-time sign-in button (7 days).
- **Staff sign-in:** email and password (at least 10 characters, stored only as a scrypt
  hash). Nobody can sign themselves up: only emails in `PORTAL_ADMINS` (owners) or added
  on **Staff logins** can create a password, through a one-time emailed link (7 days when
  invited, 1 hour for "First time, or forgot your password?"). Removing someone ends their
  access straight away, and changing a password signs out older sessions. Sign-ins are in
  the access log.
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

Owners in `PORTAL_ADMINS` and anyone added on **Staff logins** sign in at **/login/** via the clover (or **/login/?as=staff**)
and land on **/staff/**:

- **Students:** totals (collected, outstanding, past due, due in the next 30
  days, documents and medical forms received), filters (past due, balance
  owing, paid in full, missing documents, missing medical info, medical
  alerts), search, and one row per student with payments, next installment,
  missing documents and medical alerts (allergies, medication, conditions,
  passport expiring too soon).
- **Applications tab (website intake):** every application submitted at /apply is saved
  to the dashboard as an applicant (encrypted like everything else) and the usual
  "New ILE application" email to the team now links straight to it. Staff read the
  full application and click **Approve** or **Not accepted**. Approving turns on the
  family's dashboard, fills their profile from the application (name, birthdate, age,
  gender, grade, school, address, phones, both parents, T-shirt size, bike, diet) and
  sends the congratulations email with their sign-in link and next steps. *Not
  accepted* can optionally send a kind "not this year" email. Either can be undone.
- **Applicants, accepted, withdrawn:** every student has a status. **Applicants**
  are tracked (profile, paperwork checklist, payments) but can't sign in.
  *Accept* turns on the family's access and (ticked by default) sends the
  welcome email. **Withdrawn** students keep their records but can't sign in.
  Each status has its own filter; only accepted students count in the totals.
- **Spreadsheet replacement:** each student's page holds everything from the
  old *ILE Applicants* workbook: program, middle name, sex, birthdate (age at
  departure is worked out), grade, shirt size, school, address, phones, both
  parents with phones, lives with, connecting flights, extension, bike, fun
  fact and private staff notes. The checklist follows the spreadsheet's
  columns (applications, recommendations, transcript, acceptance packet,
  handbook, flight info, medical, agreement, passport, permission to travel,
  physician's forms, picture, medical deposit, insurance card, reminder).
  Uploads, medical info and returned forms tick their own items; when adding a
  blank form, staff choose which checklist item it ticks.
- **Import:** *Import* takes the .xlsx (or .csv) workbook, matches columns by
  heading, shows everything before saving, skips students already present,
  imports the Canceled tab as withdrawn and the Donations tab as donations.
  Nothing is emailed by importing.
- **Download applicant spreadsheet:** the same columns, in the same order, as
  the old workbook, for anyone who still wants Excel.
- **Donations:** gifts from societies and individuals with totals; applying
  one to a student records a scholarship payment on their account (editing or
  removing the donation updates it).
- **Status:** *Mark as withdrawn* ends the family's access
  straight away (open sessions included) but keeps their payments, forms and
  files; *Restore to accepted* turns it back on. Withdrawn students sit under
  their own filter and don't count in the totals or the travel roster.
- **Welcome email:** ticking *Email the family their acceptance & welcome
  pack* when adding a student (or *Send welcome email* on their page) emails
  each parent their own sign-in button (works once within 7 days), every form
  with instructions, the blank forms as attachments, where to mail originals,
  the payment schedule and how to pay, and key dates. A student email gets a
  shorter version without payments. *Preview welcome email* shows exactly what
  goes out. The test site never sends it.
- **Forms returned by mail:** when adding a blank form, choose how families
  return it: upload, or mail the original (optionally notarized), e.g. the
  parent release. Mail-in forms show the office mailing address on the
  family's dashboard; staff tick *Mark received* under *Originals by mail*
  when the paper arrives. Set the address once under *Trip → Office mailing
  address*; it's also used for checks.
- **Scheduled emails (Emails tab):** staff write an email once and choose when it goes
  (a set date, N days before departure, N days after return, or N days after a family is
  accepted) and who gets it (all accepted families, or only those missing documents,
  forms, passport or medical info, with a balance, or paid in full; optionally students
  too). The daily task sends it on the day, once per family, with merge fields
  ({{parent_first}}, {{student_first}}, {{days_to_go}}, {{missing_items}}, {{balance}}…)
  and the family's own sign-in button. Preview, send a test to yourself, send now, or
  switch on/off. A starter set for ILE's usual deadlines can be added in one click
  (switched off until reviewed).
- **Payment reminders:** parents get an email 10, 7 and 3 days before each
  installment is due (timing editable), skipped once it's paid; partial payments ask
  for what's left. Never sent to students, applicants or withdrawn families.
- **Checks in the mail:** a parent who chooses *Check by mail* can click *I've mailed my
  check* and enter the amount, date mailed and (optionally) check number. The office gets an
  email, the student shows "Check on the way" in the list and on *Payments*, reminders pause
  for up to three weeks, and staff click *Record as received* when it arrives (it becomes a
  check payment).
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
- **Access:** families use emailed one-time codes, staff use hashed passwords; wrong
  attempts are limited; signed, HTTP-only session cookies (30 days for families, 12 hours
  for staff). Families see only their own student; students don't see payments; only
  `PORTAL_ADMINS` and people on Staff logins reach the management area.
  Documents are served only after that check — there are no public file URLs.
- **Uploads:** PDFs and photos only (checked by file content), 10 MB maximum.
- **Audit trail:** see the Access log above.
- **Backups:** back up `PORTAL_DATA_DIR` nightly (it is already encrypted), e.g.
  DigitalOcean droplet backups or an rsync to storage the office controls.
  Test a restore once before the season starts.
- **Who can reach the raw files:** anyone with root on the server. Keep root
  access to the people who need it (currently Edwin).

## Test site (before going live)

Run a private copy for staff to try everything with made-up families. **Step-by-step server setup: [STAGING.md](STAGING.md).**

- **Address:** e.g. `https://test.irishlifeexperience.com` (behind Cloudflare
  Access or simply unlisted; it is `noindex` and blocked in robots.txt).
- **How:** a second pm2 app on the same server running the `portal` branch, on
  its own port (e.g. 3003), with an Apache vhost proxying to it.
- **Its own settings and data:** `SITE_URL=https://test.irishlifeexperience.com`,
  `PORTAL_TEST_MODE=1`, its own `PORTAL_DATA_DIR` (e.g. `/var/www/webroot/ile/portal-test-data`),
  its own `PORTAL_SECRET` and `PORTAL_ENCRYPTION_KEY`, and `PORTAL_ADMINS` set to
  the testers' emails. **Never point it at the real data folder.**
- **Test mode** shows a yellow "TEST SITE" bar, shows sign-in codes and password links on screen
  instead of emailing them (so no email setup is needed), and gives staff a
  **Load 6 sample families** button (made-up `.test` emails). Test mode can't
  switch on for irishlifeexperience.com itself, even if the variable is set.
- **Memory:** the server has 1.7 GB shared by three apps; the test app adds
  roughly 100–150 MB. Stop it (`pm2 stop ile-test`) when testing is done.

**What to test:** sign in as staff → load sample families → open a student,
record a check, tick checklist items, add a blank form. Then sign in on the
family Login page as a sample parent (e.g. `demo.parent@family.test`) →
upload a document, fill in medical info → back in staff, see it arrive,
download the CSVs, check the access log.

## Going live — checklist

1. **Edwin (server, ~30 minutes):**
   - Create the data folder: `sudo mkdir -p /var/www/webroot/ile/portal-data && sudo chown ile: /var/www/webroot/ile/portal-data && sudo chmod 700 /var/www/webroot/ile/portal-data`
   - Add the environment variables below to the `ile` pm2 app and restart it.
   - Set up nightly backups of the data folder.
2. **Merge the pull request** and run `deploy-ile`, then `node scripts/warm-images.mjs`.
3. **Staff:** sign in at /login/?as=staff, open *Trip, forms & itinerary*, fill in
   the itinerary, flights, contacts and **office mailing address**, and upload the
   blank forms (parent release: *mail the original, notarized*; medical form:
   *upload*).
4. **Add students** as they're accepted, with *welcome email* ticked.
5. **Test with one real family** (or a staff member's own email as a pretend
   parent), then email all families: "Sign in at irishlifeexperience.com → Login."
6. **Update the privacy policy** to cover the medical, passport and photo
   information collected, who can see it and how long it's kept.

## Server setup (once)

**Portal address.** `portal.irishlifeexperience.com` is served by the same `ile` app as the main site. `proxy.ts` sends /login, /portal and /staff to the portal address and everything else back to the main site (test sites and local are one address, so it does nothing there). The server needs a vhost for it that proxies to `127.0.0.1:3002` like the main one, with a certificate Cloudflare accepts, and mod_proxy's default `X-Forwarded-Host` left on. **Do this before merging**: once merged, the site's Login button goes to that address. The Stripe webhook stays on the main address.

Set these environment variables for the `ile` app, then deploy:

| Variable | What it is |
|---|---|
| `PORTAL_SECRET` | A long random string that signs sign-in cookies. Generate with `openssl rand -base64 48`. **Required.** |
| `PORTAL_ADMINS` | Comma-separated owner emails, always allowed into /staff/, e.g. `taryn@irishlifeexperience.com,gerardo@…`. Each one creates a password with "First time, or forgot your password?", then adds other staff on **Staff logins**. |
| `PORTAL_DATA_DIR` | A folder **outside** the app directory, writable only by the `ile` user (`chmod 700`), e.g. `/var/www/webroot/ile/portal-data`. Back it up — it holds payment records, medical details and passport copies of minors, so keep backups encrypted and access limited. |
| `PORTAL_ENCRYPTION_KEY` | Encrypts the data and uploads. Generate once with `openssl rand -base64 32`. **Required. Save a copy in the office password manager — without it the data can't be read.** |
| `SENDGRID_API_KEY` | Already used by the application form; sign-in emails use it too. |
| `STRIPE_SECRET_KEY` | Optional. `sk_live_…` to turn on "Pay online" (with the key below). Leave unset to hide it. See STRIPE_INTEGRATION_TODO.md. |
| `STRIPE_PUBLISHABLE_KEY` | With Stripe: the matching `pk_live_…`. It's public by design; the embedded card form needs it. |
| `STRIPE_WEBHOOK_SECRET` | With Stripe: in the Stripe dashboard add a webhook to `https://irishlifeexperience.com/api/stripe/webhook/` for `checkout.session.completed` and `checkout.session.async_payment_succeeded` (bank payments), and paste its `whsec_…` here. |
| `PORTAL_CRON_SECRET` | For the daily task (payment reminders and scheduled emails). Generate with `openssl rand -hex 32`. |

**Daily task (payment reminders and scheduled emails).** Add one line to the `ile` user's crontab
(`sudo -u ile crontab -e`) so they go out each morning (13:00 UTC = 9 a.m. Eastern):

```
0 13 * * * curl -fsS -X POST -H "Authorization: Bearer <PORTAL_CRON_SECRET>" http://127.0.0.1:3002/api/portal/cron/daily/ >/dev/null
```

Use the same value as `PORTAL_CRON_SECRET`. Staff set the timing (default: 10, 7 and 3 days
before each due date) under *Trip → Payment reminder emails*, see upcoming and
sent reminders on *Payments → Payment reminders*, and can pause one family or send a
reminder now from the student's page.

## Each year

1. Sign in with a staff email and open **Admin → Edit trip** to update dates,
   flights, itinerary, packing list, important dates and contacts.
2. Add each accepted student (**Admin → Add a student**) with their guardians'
   emails. The payment schedule and checklist fill in automatically.
3. Tell families to sign in at irishlifeexperience.com → Login.
