# Production & deploy

**This repo (`gbarrera74/ile`) is the real Irish Life Experience site.** It is what
serves **https://irishlifeexperience.com** (and `www`, which 301s to the apex).

The older `gbarrera74/irishlifeexperience` repo is the previous build. It was swapped
onto `new.irishlifeexperience.com` on 2026-10-10 and is kept only as a fallback.
`new.` sends `X-Robots-Tag: noindex, nofollow`. Do not deploy new work there.

## Where it runs

| | |
|---|---|
| Server | `104.131.166.16` |
| Directory | `/var/www/webroot/ile/public_html` (owned by the `ile` user) |
| Process | pm2 app `ile`, run by the `ile` user, `npm start` on `127.0.0.1:3002` |
| Web server | Apache `httpd` proxies `irishlifeexperience.com` → `127.0.0.1:3002` (`/etc/httpd/conf.d/01-irishlifeexperience*.conf`) |

## Deploy

Push to `main`, then run the deploy script on the server. You must be in the
`deployers` group.

```bash
ssh <your-username>@104.131.166.16 deploy-ile
```

`deploy-ile` (`/usr/local/bin/deploy-ile`) pulls `origin/main`, runs an atomic build
(`/usr/local/sbin/ile-atomic-build`; a failed build keeps the previous `.next`) and then
`pm2 restart ile`. It takes about 1–2 minutes. Each run is logged to syslog and
`/var/log/deploy-ile.log`.

## After deploying: warm the image cache

Each deploy starts with an empty image cache, so the first visitor to each photo
waits while the server resizes it. Right after `deploy-ile`, run:

```bash
node scripts/warm-images.mjs
```

It takes a few minutes and makes every photo on the main pages load instantly.
(Permanent fix, for whoever manages the server: keep `.next/cache/images` between
builds in `ile-atomic-build`.)

## Rules

- **Always use `deploy-ile`.** Do not run `git pull`, `npm` or `pm2` by hand as root.
  Everything must run as the `ile` user, and a plain `git pull` as root fails
  (the remote uses the `github-ile` SSH alias, which only exists for `ile`).
- If `ile` is crash-looping with `next: command not found`, `node_modules` is
  incomplete. Fix: `sudo -u ile npm --prefix /var/www/webroot/ile/public_html ci`, then
  `sudo -u ile pm2 restart ile`.
- The server has 1.7 GB RAM shared by three apps and relies on a 2 GB swapfile for
  builds. Do not run builds in parallel.
