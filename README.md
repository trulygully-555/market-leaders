# Market Leaders

Public market monitor: liquid leaders, insider flow, money flow.
One Vercel serverless function (api/index.mjs) rendering HTML from Neon Postgres, data pushed daily from the Market Leaders space. No framework: Next.js shipped 103KB of JS for a page whose only client work is tabs/sort/theme (~1.5KB inline). Removed Jan 2 2027.

## Daily data push
1. Export space payloads (getbootstrap, gethome, getmoneyflow) into data/seed.json shape {bootstrap, insider, moneyflow}.
2. Run: node --env-file=.env.local scripts/push-data.mjs

Site reads Neon server-side and fails loudly if the database is unreachable
or empty. data/seed.json is only a push input / dev fixture, never a runtime
fallback: stale seed must not pose as live data.
Schema: db/schema.sql. Plan: PLAN.md.

## Hybrid backup (fallback, added Jan 1 2027)

Muse stays primary. Standalone code is only a safety net so the site
still updates if Muse is down or out of credits.

- Primary: space scan, push to Neon weekdays 17:10 ET, Sat 11:20 ET.
- Backup: GitHub Actions `.github/workflows/backup-push.yml`, weekdays
  22:10 and 23:10 UTC (covers DST; second run no-ops), plus manual
  dispatch. It reads the latest bootstrap `as_of` in Neon. If that is
  already today (ET), it exits without touching anything. Only if the
  primary push missed does it run `scripts/backup-scan.mjs` (Alpaca SIP
  daily bars, TradingView scanner for the over-$500M market-cap
  universe, PA's exact ADR/RS/adrdv5 scan) and upsert a fresh bootstrap
  snapshot with new liquid leaders.
- Carried, not invented: verdict, breadth, theme board and candidates
  copy forward from the last space payload, flagged in
  `snapshot.source = "backup-alpaca"` and `snapshot.backup`. Insider and
  money flow rows are untouched; their dates and stale flags keep
  showing. No insider/money standalone yet.
- Themes come from `data/theme-map.json` (seeded from the space).
  Unknown tickers show "Unclassified" and get flagged in the workflow
  log; add them to the map by hand. Never broad-bucketed silently.
- Verified Jan 1 2027 against Dec 31 space data: backup top 10 matched
  the space exactly, same names, same order, same RS.

### Secrets PA must add (GitHub repo Settings > Secrets and variables > Actions)

- `DATABASE_URL` — Neon pooled connection string (same value as Vercel).
- `ALPACA_API_KEY_ID` — Alpaca paper key ID.
- `ALPACA_API_SECRET_KEY` — Alpaca paper secret key.

Until those three exist, the workflow fails harmlessly and the primary
path is unaffected. Test locally: `node --env-file=.env.local scripts/backup-push.mjs --dry-run`.
