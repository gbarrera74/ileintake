# Family dashboard (/portal) and staff management (/staff)

Everyone signs in at **portal.irishlifeexperience.com** (the site's **Login** button goes there). Families enter their email and
get a 6-digit code. Staff click the small **clover** in the bottom-right corner of the sign-in card (or
bookmark **portal.irishlifeexperience.com/login/?as=staff**) and use their email and password, then a 6-digit code from an authenticator app. Everyone gets the same neutral
message, so the page can't be used to find out who is staff or enrolled. The two areas keep separate sessions:

| | Address | Who | Sign-in |
|---|---|---|---|
| **Family dashboard** | portal.irishlifeexperience.com/portal/ | Parents, guardians and students on an enrollment | /login/ |
| **Staff management** | portal.irishlifeexperience.com/staff/ | Emails in `PORTAL_ADMINS` or on **Staff logins** | /login/ → clover, or /login/?as=staff |

A family session can't open staff pages and a staff session can't open family
pages. Staff see a family's dashboard read-only via **Family view** on each
student. Staff sessions last 12 hours (or end after 2 idle hours); family sessions last up to 30 days (or end after 14 idle days). Families can end every session at once with **Sign out everywhere**.

## The ILE Portal app

The portal installs as an app (a Progressive Web App): an **ILE Portal** icon on the phone or computer that opens full screen, with the marketing menu and footer hidden. No app store is involved, and updates arrive with each deploy. A slim bar on the dashboards offers it: a button on Android and on desktop Chrome and Edge, instructions on iPhones. It's defined by `public/portal.webmanifest` and `lib/portal/appMeta.ts`. There's deliberately no offline storage, since these pages hold medical and payment details.

## How it works

- **Family sign-in:** no password. A parent, guardian or student enters their email
  and gets a 6-digit code (valid 15 minutes, one use, 5 tries, newest code only); the
  session then lasts 30 days. Only emails on an accepted enrollment get a code. The
  welcome, reminder and scheduled emails also carry a one-time sign-in button (7 days).
- **Staff sign-in:** email and password (at least 10 characters, stored only as a scrypt
  hash), then a 6-digit code from an authenticator app (Google/Microsoft Authenticator,
  1Password…). The first sign-in shows a QR code to set the app up and 8 one-time
  **recovery codes** to save in the password manager. Nobody can sign themselves up: only
  emails in `PORTAL_ADMINS` or added on **Staff logins** can create a password, through a
  one-time emailed link (7 days when invited, 1 hour for "First time, or forgot your
  password?"). A new password never signs anyone in by itself, so a stolen email can't skip
  the authenticator. Removing someone ends their access straight away, and changing a
  password signs out their older sessions. Sign-ins are in the access log. The test site
  skips the authenticator step (`PORTAL_STAFF_MFA=off` does the same anywhere, for emergencies only).
- **Owners and staff:** owners (everyone in `PORTAL_ADMINS`, plus anyone an owner promotes on
  **Staff logins**) can add and remove staff logins, reset someone's authenticator and permanently
  delete a student. Other staff can do everything else. If someone loses their phone and their
  recovery codes, an owner clicks **Reset authenticator**; they set it up again at their next sign-in.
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
- **Data:** a MariaDB database (`ile_portal`). Each student, trip, donation, staff login and
  email is one encrypted row, so edits are saved safely even if two people save at once or the
  server restarts mid-save, and only the rows that changed are written. Uploaded files stay in
  `PORTAL_DATA_DIR/uploads/`. An older `portal.json` is imported automatically, once, the first time
  the app starts against an empty database (it's renamed `portal.json.imported`).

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
  **Edit application** (top right) lets any staff member correct what the family typed, before
  or after a decision. The same corrections carry over to the student record; nothing else there
  changes, no email is sent, and the access log records which answers were edited and by whom.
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

- **Where it lives:** on ILE's own server (104.131.166.16): the MariaDB database `ile_portal`
  (reachable only from the server itself) and `PORTAL_DATA_DIR`, a folder outside the website
  files that only the `ile` user can read (`chmod 700`). Nothing is stored with a third party except
  card payments, which Stripe handles (card numbers never touch ILE's server).
- **Encrypted at rest:** every record in the database, the access log and every uploaded
  document are encrypted with AES-256-GCM using `PORTAL_ENCRYPTION_KEY`. A database dump, a copy of
  the folder or a backup is unreadable without the key. Keep the key in the office password
  manager as well as on the server: **losing it means losing the data.**
- **Encrypted in transit:** HTTPS via Cloudflare, as for the rest of the site.
- **Access:** families use emailed one-time codes; staff use a hashed password plus an
  authenticator code. Wrong attempts are limited, and the limits live in the database so
  restarts and deploys don't reset them (5 requests per email and address per 15 minutes, and 10 wrong
  codes per email per hour). A session is a random id in an HTTP-only cookie; the session itself is a
  database row, so it can be ended any time (sign out, sign out everywhere, password change, removal).
  Families see only their own student; students don't see payments; only `PORTAL_ADMINS` and people on
  Staff logins reach the management area. Documents are served only after that check — there are no
  public file URLs. Buttons in emails open a page with an **Open my dashboard** button, and the one-time
  link is only used up when that is pressed (mail scanners that open links first can't spoil it); email
  links last 3 days.
- **Uploads:** PDFs and photos only (checked by file content), 10 MB each, 40 files and 150 MB per
  student. Every file is scanned before it is saved (see *Virus scanning* below), and blocked files are
  written to the access log. Uploaded files are served with a policy that stops them running anything or
  loading anything from the site.
- **Medical and passport records need a fresh authenticator code.** Signing in opens everything for 15
  minutes (`PORTAL_STEPUP_MINUTES`); after that, a staff member opening a student's medical & emergency
  details, a passport scan, insurance card, physician's form or "other" document, or downloading the
  travel roster or applicant spreadsheet, is first asked for a code from their authenticator app (or a
  recovery code). Until then the details aren't sent to the browser at all, only a "locked" notice.
  Each check, failure and held-back request is logged. A student's own family opens their documents
  without this. Not asked on the test site.
- **Browser protections:** the dashboard can't be shown inside another site's frame, forms can only
  post back to itself, and referrers aren't sent to other sites. A stricter script policy is in
  report-only mode (see `next.config.ts`).
- **Audit trail:** see the Access log above. Entries are encrypted and kept for 2 years
  (`PORTAL_AUDIT_DAYS`). It records, with who, when and (for sign-ins) the address, and never the
  contents of medical or document records:
  - **Sign-ins:** every family and staff sign-in, sign-out and "sign out everywhere"; code and link requests;
    failed and blocked attempts (a flood of blocked attempts is logged once an hour, so it can't fill the log).
  - **Records:** opening a student record, viewing medical & passport details, opening or downloading
    a document, refused or held-back requests, uploads, deleted documents, blocked uploads, and every
    data export.
  - **Changes:** adding or editing a student (which parts changed, and old → new for price), payments recorded or
    deleted, trip and form changes, imports, medical info updates by families, staff logins added,
    removed, promoted or reset, permanent deletions, scheduled emails and reminders sent, and the daily task.
  - **Money:** online payments started and recorded, plus failed bank payments, refunds and disputes from Stripe.
  - **Searching:** the Access log page shows the newest 500 entries and has a search box (for example "failed", "passport" or a name).
- **Payments that come back:** failed bank payments, refunds and disputes reported by Stripe are
  taken off the ledger (refunds and lost disputes become negative payments), flagged in red on the student's
  page and the staff home, emailed to the office, and recorded in the access log. Staff click *Mark handled*.
- **Backups:** see *Backups and restore* below.
- **Keep the server's front door shut.** The sign-in limits identify visitors by the address
  Cloudflare reports. Make Apache accept web traffic only from
  [Cloudflare's address ranges](https://www.cloudflare.com/ips/) (firewall rule on ports 80/443), or anyone who finds the
  server's real address could forge it. Add a Cloudflare *rate limiting* rule on `/login/*` as well, e.g. 20 requests per
  minute per address, and consider Cloudflare Turnstile on the sign-in form if a real parent is ever locked out by a stranger.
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
   - Create the database and its two users (edit the passwords in the file first): `mariadb -u root -p < scripts/portal-db-setup.sql`
   - Add the environment variables below to the `ile` pm2 app and restart it. The first start creates the tables.
   - Set up the nightly backup and **test a restore** (see *Backups and restore*).
   - Lock Apache to Cloudflare's addresses and add the `/login/*` rate-limit rule (see *Security*).
   - Add the webhook events listed under `STRIPE_WEBHOOK_SECRET` below.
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
| `PORTAL_DATA_DIR` | A folder **outside** the app directory, writable only by the `ile` user (`chmod 700`), e.g. `/var/www/webroot/ile/portal-data`. It holds the uploaded files (passport copies, photos) of minors, so keep backups encrypted and access limited. |
| `PORTAL_DB_URL` | The MariaDB login, e.g. `mysql://ile_portal:<password>@127.0.0.1:3306/ile_portal` (a password with symbols must be URL-encoded). Or set `PORTAL_DB_HOST`, `PORTAL_DB_PORT` (or `PORTAL_DB_SOCKET`), `PORTAL_DB_USER`, `PORTAL_DB_PASSWORD` and `PORTAL_DB_NAME` separately. **Required.** |
| `PORTAL_ENCRYPTION_KEY` | Encrypts the data and uploads. Generate once with `openssl rand -base64 32`. **Required. Save a copy in the office password manager — without it the data can't be read.** |
| `SENDGRID_API_KEY` | Already used by the application form; sign-in emails use it too. |
| `STRIPE_SECRET_KEY` | Optional. `sk_live_…` to turn on "Pay online" (with the key below). Leave unset to hide it. See STRIPE_INTEGRATION_TODO.md. |
| `STRIPE_PUBLISHABLE_KEY` | With Stripe: the matching `pk_live_…`. It's public by design; the embedded card form needs it. |
| `STRIPE_WEBHOOK_SECRET` | With Stripe: in the Stripe dashboard add a webhook to `https://irishlifeexperience.com/api/stripe/webhook/` for these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed`, and paste its `whsec_…` here. |
| `PORTAL_CLAMD` | Optional. Address of a ClamAV daemon, e.g. `unix:/run/clamd.scan/clamd.sock` or `10.0.0.5:3310`. When set, every upload is also scanned by ClamAV, and uploads are refused if it can't be reached. See *Virus scanning*. |
| `PORTAL_STEPUP_MINUTES` | Optional. How long an authenticator check keeps medical and passport records open; default 15. |
| `PORTAL_AUDIT_DAYS` | Optional. How long the access log is kept; default 730 (two years). |
| `CONTACT_TO` | Optional. Where the office alerts go (checks in the mail, failed payments, refunds, disputes); default `info@irishlifeexperience.com`. |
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

## Virus scanning

Every upload is checked after the file-type check and before it is saved. Families see a plain "didn't pass our safety check" message; the reason goes in the Access log (*upload blocked by safety scan*).

- **Built in (always on, nothing to install):** the standard EICAR test file; scripts or PHP hidden inside a photo; and PDFs that carry programs: embedded files, launch actions, multimedia and, except in blank/fillable forms (some legitimately use JavaScript), JavaScript. PDFs are also inspected inside their compressed objects, and names disguised with `#` escapes are decoded first. This catches the common tricks but is **not** a full antivirus: it knows nothing about malware signatures.
- **ClamAV (optional, recommended if you can run it):** set `PORTAL_CLAMD` and every upload and the applicant spreadsheet are also streamed to ClamAV's daemon (`clamd`) over its standard socket. **If it is configured but unreachable, uploads are refused** rather than accepted unchecked, so monitor it.

**Resource warning:** `clamd` loads its virus signatures into memory, typically 1 GB or more, and this server has 1.7 GB shared by three apps. Don't install it on the same machine unless the server is upsized. Options: (1) upsize the server; (2) run `clamd` on a small separate machine and set `PORTAL_CLAMD=<its private address>:3310`. That protocol is not encrypted, so only do this over a private network or VPN, never the open internet; (3) stay on the built-in checks only. Whatever you pick, the staff who open uploads should keep their computers' own antivirus on.

On a RHEL-style server (this one uses `httpd`), the install is roughly: `dnf install epel-release && dnf install clamd clamav-update`, set `LocalSocket /run/clamd.scan/clamd.sock` in `/etc/clamd.d/scan.conf`, run `freshclam` once, `systemctl enable --now clamd@scan`, make sure the `ile` user can read the socket, then set `PORTAL_CLAMD=unix:/run/clamd.scan/clamd.sock` and restart the app. Test with the EICAR file (any text file holding the standard EICAR string): the upload should be refused.

## Backups and restore

Everything the dashboard holds is in two places: the **MariaDB database** and **`PORTAL_DATA_DIR`** (uploaded files). `scripts/portal-backup.sh` copies both into one encrypted archive, checks that the archive opens, keeps the newest 30, and can copy it to another machine.

1. Create a login file for the read-only backup user (`/etc/ile-portal-backup.my.cnf`, `chmod 600`): `[client]`, `user=ile_portal_backup`, `password=<the backup password>`.
2. Create a passphrase file (`openssl rand -base64 32 > /etc/ile-portal-backup.pass; chmod 600 …`) and **also save the passphrase in the office password manager**.
3. Create `/etc/ile-portal-backup.env` (`chmod 600`) with `PORTAL_BACKUP_DIR=/var/backups/ile-portal`, `PORTAL_BACKUP_PASSPHRASE_FILE=/etc/ile-portal-backup.pass`, `PORTAL_DB_DEFAULTS_FILE=/etc/ile-portal-backup.my.cnf`, `PORTAL_DATA_DIR=…` and (strongly recommended) `PORTAL_BACKUP_COPY_TO=<user@another-machine:path/>` so a copy survives losing this server.
4. Add to root's crontab: `30 7 * * * /var/www/webroot/ile/public_html/scripts/portal-backup.sh >> /var/log/ile-portal-backup.log 2>&1`. Check the log now and then; the script prints `ok <file>` on success and an error otherwise.

An archive can only be read with **both** the backup passphrase and (for the contents) `PORTAL_ENCRYPTION_KEY`. Keep copies of both away from the server.

**Restore (practise this once before the season, into a scratch database):**

```bash
mkdir restore && openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass file:/etc/ile-portal-backup.pass -in ile-portal-<date>.tar.enc | tar -C restore -xf -
mariadb -u root -p -e "CREATE DATABASE ile_portal_restore CHARACTER SET utf8mb4"
mariadb -u root -p ile_portal_restore < restore/database.sql      # the data
tar -C /var/www/webroot/ile/portal-data -xf restore/files.tar      # the uploaded files
```

For a real restore, load into `ile_portal` instead (drop and recreate it first) with the app stopped, then start it with the same `PORTAL_ENCRYPTION_KEY`.

## Tests

`npm test` runs the checks for the dashboard's data layer, sign-in codes and links, rate limits, authenticator codes, legacy-file import and Stripe events. They need a local MariaDB where the current user may use a database named `test_ile_portal_ci` (the Homebrew default allows any database starting `test_`). Override with `PORTAL_DB_NAME`, `PORTAL_DB_USER`, `PORTAL_DB_PASSWORD`. For local development with nothing set, the app uses the database `test_ile_portal`.

## Each year

1. Sign in with a staff email and open **Admin → Edit trip** to update dates,
   flights, itinerary, packing list, important dates and contacts.
2. Add each accepted student (**Admin → Add a student**) with their guardians'
   emails. The payment schedule and checklist fill in automatically.
3. Tell families to sign in at irishlifeexperience.com → Login.
