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

```bash
git remote set-url origin https://github.com/mobileinnovationth/gps-gateway-console.git
```

The API runs at `http://116.68.145.228:80`, not on this server. The web server must forward `/api/`
to it, so the browser never calls the API directly (the API has no CORS). For Nginx:

```nginx
location /api/ {
    proxy_pass http://116.68.145.228:80;
    proxy_set_header Origin "";   # the API answers 403 to an Origin it does not allow
}
```

This hop is plain HTTP, so logins and tokens cross it unencrypted.

## 3. Deploy

The web server serves `/opt/internal-site/gateway/dist` directly, so building in place is the
whole deploy. pm2 is no longer used.

```bash
cd /opt/internal-site/gateway
npm run deploy        # git pull --ff-only && npm ci && npm run build
```

`npm run build` type-checks first and stops on a type error before touching `dist/`. The site is
live from `dist/` while it rebuilds, so a failed build can leave it broken until the next good one.
There is no rollback copy: to go back, check out the previous commit and build again.

### Environment (`.env.production`)

`npm run build` reads `.env.production`. Values are baked into `dist/` at build time: after
changing one, build again.

| Variable                | Used by          | Meaning                                                                 |
| ----------------------- | ---------------- | ----------------------------------------------------------------------- |
| `VITE_API_BASE_URL`     | the built site   | Path the browser calls the API on (`/api/v1`, same host as the console) |
| `VITE_API_PROXY_TARGET` | dev server only  | Where `npm run dev` forwards `/api/`. The built site ignores it         |

`VITE_API_PROXY_TARGET` does not decide where the deployed console sends API calls: the web
server's `/api/` proxy does. Changing it and rebuilding does not fix a deployed console that cannot
reach the API. `/health-api` shows both values (Web section). Anyone can open that page, so do not
put anything secret in these variables.

## 4. Check

Open `/health-api` on the console (for example `https://<console host>/health-api`). The page needs no
login and is not in any menu: type the URL.

- **Web → Version / Build time**: the new version from `package.json` and a build time of just now.
  An old build time means the browser still has the previous build, or the build did not finish.
- **Status**: "API is up", with the fields `GET /api/v1/health` answered (`APP_ENV`, `app`, ...) and
  the response time.
- "API is down" with HTTP 502 / 503 / 504 or no answer: the console is deployed but the web server
  got no good answer from the API at `http://116.68.145.228:80`. From the console server, run
  `curl -i http://116.68.145.228:80/api/v1/health`: if it fails, check the API service and the
  network or firewall between the two servers; if it works, check the web server's `/api/` proxy.
- "API is down" with HTTP 200, 404 or 405: the web server answered `/api/...` itself instead of
  forwarding it to the API (for example Nginx's "405 Not Allowed" on the login POST). Fix the web
  server config so `/api/` is proxied to `http://116.68.145.228:80`.

Then sign in and open a few menu pages (they should not land on `/menu/...` "not available" pages).
On a problem, check the browser's network tab for `/api` errors, then the web server's error log.

The web server must answer every path that is not a file in `dist/` (such as `/health-api` or
`/dashboard`) with `dist/index.html`; otherwise reloading those pages gives 404.
