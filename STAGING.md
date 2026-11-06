# Test site: test.irishlifeexperience.com

A private copy of the site running the `portal` branch, so ILE staff can try the
family dashboard and staff management area with made-up families before it goes
live. It mirrors how production runs (see DEPLOY.md) but with its **own folder,
process, port, settings and data**. It never touches the live site or live data.

| | Production | Test site |
|---|---|---|
| Address | irishlifeexperience.com | test.irishlifeexperience.com |
| Folder | `/var/www/webroot/ile/public_html` | `/var/www/webroot/ile-test/public_html` |
| pm2 app | `ile` on 127.0.0.1:3002 | `ile-test` on 127.0.0.1:3003 |
| Branch | `main` | `portal` |
| Dashboard data | database `ile_portal` + `PORTAL_DATA_DIR` (live) | database `ile_portal_test` + `/var/www/webroot/ile-test/portal-data` (sample only) |

Estimated time: about an hour. Everything below runs as root unless noted.

## 1. DNS (Cloudflare)

Add a proxied record: **`test` → `104.131.166.16`** (orange cloud on), same as the
apex record. Use the same SSL mode as the main site.

## 1b. Test database

The test site gets its **own** database and user, never the live one:

```bash
sudo mariadb -e "CREATE DATABASE ile_portal_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'ile_portal_test'@'localhost' IDENTIFIED BY '<openssl rand -base64 24>';
  GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX ON ile_portal_test.* TO 'ile_portal_test'@'localhost';"
```

The tables are created the first time the app starts.

## 2. Folder and code (as the `ile` user)

```bash
sudo mkdir -p /var/www/webroot/ile-test/portal-data
sudo chown -R ile: /var/www/webroot/ile-test
sudo chmod 700 /var/www/webroot/ile-test/portal-data
sudo -u ile git clone --branch portal github-ile:gbarrera74/ile.git /var/www/webroot/ile-test/public_html
cd /var/www/webroot/ile-test/public_html && sudo -u ile npm ci && sudo -u ile npx next build
```

(`github-ile` is the SSH alias the `ile` user already uses for the live repo.)
Do the build when the live site is quiet. The server has 1.7 GB of RAM plus swap,
so don't run it at the same time as `deploy-ile`.

## 3. Settings (pm2 ecosystem file, not committed)

Create `/var/www/webroot/ile-test/ecosystem.config.cjs`, owned by `ile`, `chmod 600`:

```js
module.exports = { apps: [{
  name: 'ile-test',
  cwd: '/var/www/webroot/ile-test/public_html',
  script: 'node_modules/next/dist/bin/next',
  args: 'start -p 3003 -H 127.0.0.1',
  max_memory_restart: '350M',
  env: {
    NODE_ENV: 'production',
    SITE_URL: 'https://test.irishlifeexperience.com',   // keeps it noindex + enables test mode
    PORTAL_TEST_MODE: '1',                               // sign-in codes on screen, sample families
    PORTAL_DATA_DIR: '/var/www/webroot/ile-test/portal-data',
    PORTAL_DB_URL: 'mysql://ile_portal_test:<that password, URL-encoded>@127.0.0.1:3306/ile_portal_test',
    PORTAL_SECRET: '<openssl rand -base64 48>',          // different from production
    PORTAL_ENCRYPTION_KEY: '<openssl rand -base64 32>',  // different from production
    PORTAL_ADMINS: '<tester emails, comma-separated>',
  },
}] }
```

Do **not** add the SendGrid or HubSpot keys, or any **live** Stripe key, here. To try
card payments on the test site, add Stripe **test** keys only (`STRIPE_SECRET_KEY=sk_test_…`,
`STRIPE_PUBLISHABLE_KEY=pk_test_…`); test cards like 4242 4242 4242 4242 never charge
anyone. See STRIPE_INTEGRATION_TODO.md.

```bash
sudo -u ile pm2 start /var/www/webroot/ile-test/ecosystem.config.cjs && sudo -u ile pm2 save
```

## 4. Apache

Copy the live vhost (`/etc/httpd/conf.d/01-irishlifeexperience*.conf`) to
`/etc/httpd/conf.d/02-ile-test.conf`, then change:

- `ServerName test.irishlifeexperience.com` (remove `ServerAlias www…`)
- `ProxyPass / http://127.0.0.1:3003/` and `ProxyPassReverse / http://127.0.0.1:3003/`
- add `Header always set X-Robots-Tag "noindex, nofollow"`
- SSL: the same certificate approach as the main site, covering `test.` (a
  Cloudflare origin certificate for `*.irishlifeexperience.com` covers both)

Then run `apachectl configtest && systemctl reload httpd`.

## 5. Optional: limit who can open it

The test site holds only made-up families, but to keep it private use **Cloudflare
Access** (free for up to 50 users): Zero Trust → Access → Applications → add
`test.irishlifeexperience.com`, and allow the testers' emails.

## 6. Updating the test site

Install this as `/usr/local/bin/deploy-ile-test` (same pattern as `deploy-ile`):

```bash
#!/bin/bash
set -euo pipefail
cd /var/www/webroot/ile-test/public_html
sudo -u ile git fetch origin portal && sudo -u ile git reset --hard origin/portal
sudo -u ile npm ci --no-audit --no-fund
sudo -u ile npx next build
sudo -u ile pm2 restart ile-test
echo "✓ test site updated"
```

Then run `ssh <user>@104.131.166.16 deploy-ile-test` after each push to the `portal` branch.

## When testing is finished

`sudo -u ile pm2 stop ile-test` frees its memory. Before the launch (see the
checklist in PORTAL.md), production gets its **own** fresh `PORTAL_SECRET`,
`PORTAL_ENCRYPTION_KEY` and data folder. Nothing is copied over from the test site.
