# Deployment Guide — GPS Gateway Console

> ⚠️ Do not commit passwords or tokens to this file. Keep credentials in a password manager.

## 1. Server access

| Item     | Value                          |
| -------- | ------------------------------ |
| Host     | `172.237.73.179`               |
| SSH port | `4443`                         |
| User     | `<ssh-user>`                   |
| Password | stored in the password manager |
| Client   | PuTTY (or `ssh`)               |

```bash
ssh -p 4443 <ssh-user>@172.237.73.179
```

## 2. App location and repository

```bash
cd /opt/internal-site/gateway
```

Repository: `https://github.com/mobileinnovationth/gps-gateway-console.git`

The repository moved from `mathuladaMobile/gps-gateway-console`. If `git remote -v` on the server
still shows the old address, update it once:

```bash
git remote set-url origin https://github.com/mobileinnovationth/gps-gateway-console.git
```

The API runs on the same server at `http://localhost:9001`. The console forwards `/api` to it, so
the browser never calls the API directly (the API has no CORS).

## 3. Deploy

The web server serves `/opt/internal-site/gateway/dist` directly, so building in place is the
whole deploy. pm2 is no longer used.

```bash
cd /opt/internal-site/gateway
git pull
npm ci
npm run build
```

`npm run build` type-checks first and stops on a type error before touching `dist/`. The site is
live from `dist/` while it rebuilds, so a failed build can leave it broken until the next good one.
There is no rollback copy: to go back, check out the previous commit and build again.

## 4. Check

- Reload the console in the browser and sign in.
- The menu links open their pages (not `/menu/...` "not available" pages).
- On a problem, check the browser's network tab for `/api` errors, then the web server's error log.
