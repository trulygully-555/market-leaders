# Market Leaders

Public market monitor: liquid leaders, insider flow, money flow.
Next.js on Vercel, Neon Postgres, data pushed daily from the Market Monitor space.

## Daily data push
1. Export space payloads (getbootstrap, gethome, getmoneyflow) into data/seed.json shape {bootstrap, insider, moneyflow}.
2. Run: node --env-file=.env.local scripts/push-data.mjs

Site reads Neon server-side, falls back to data/seed.json if the database is empty.
Schema: db/schema.sql. Plan: PLAN.md.
