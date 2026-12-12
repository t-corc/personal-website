# Signals public feed

The page at `/signals/` is static GitHub Pages HTML/CSS/JS. Only
`/signals/feed.json` and `/signals/publish` are routed to this isolated Cloudflare
Worker. Existing website routes and the CRM Worker are unchanged.

## Data flow

The private Signal app's existing cloud collector writes its briefing to its own
DB, then pushes a sanitized seven-day snapshot with `PUT /signals/publish`.
The server-only `SIGNALS_PUBLISH_TOKEN` secret authorizes that one operation.
This Worker has **no model API keys, private Site credentials, scraping code,
chat, refresh or feedback actions**. Public GET/HEAD requests only read saved data.

The retained window is today plus the previous six calendar days in Europe/Madrid.
Reads enforce that window, CDN responses last 60 seconds, and an hourly cloud
cron removes expired editions physically. Private app history/bookmarks remain
intact. Stale pushes cannot replace a newer edition. Private fields are rejected
from the output by an explicit allowlist, and X URLs are reconstructed from IDs.
The data contract is mirrored at `x-ai-briefing-cloud-test/worker/public-feed-contract.js`.

## Deploy

```sh
npx wrangler@4.173.1 d1 execute tc-signals-public --remote --file schema.sql
npx wrangler@4.173.1 deploy
```

The publishing secret is already installed in both Cloudflare and Sites secret
stores. Never commit it, put it in browser code, or copy a private Site service
credential here. To retry a failed copy, the owner/cloud morning task can call
`POST /api/public-feed/sync` with `{}` on the private Signal Site. Check its
`GET /api/state` `public_feed` status. No recollection or AI request is needed.

Run checks from the Website root:

```sh
node --test workers/signals/tests/*.test.mjs
node --check signals/app.js
```
