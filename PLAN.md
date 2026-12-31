# Market Leaders site plan

Build day: Jan 1, 2027. Decisions locked Dec 31, 2026.

## Locked
- Public site, no password, no live update button for now.
- GitHub repo: trulygully-555/market-leaders (empty, access verified).
- Vercel hosts, Neon Postgres stores data (project frosty-cherry-18844550, US East, env in .env.local, gitignored).
- Muse updates the Market Monitor space, pushes finished data to Neon once a day. Site only reads Neon.
- Alpaca paper account: free SIP daily bars, 15-min delay. Primary for daily leaders scan. TradingView intraday and cross-check. EDGAR insider, ETF flows and COT for money flow.
- Leaders scan: every stock, ADR over 3%, RS over 59, score = adrdv5 x (RS/50)^2. Table: Rank, Name, Theme, RS, Today %, Week %, Dollar vol, ADR%.
- Tabs: Today, Insider Flow, Money Flow. Same look as space, dark/light, big data-as-of and stale dates.

## Build order tomorrow
1. Next.js shell in this repo, three tabs, space look.
2. Neon schema: snapshots (verdict, regime, leaders, themes), insider (ranking, calendar buys), money_flow (weekly map), theme_map.
3. Seed Neon from space actions: getstate, gethome, getinsiderdates. Money Flow export fixed Dec 31: getmoneyflow action verified, returns full tab payload.
4. Daily push script here: read space, write Neon. Wire into weekday 4:20pm refresh after space update.
5. Push to GitHub. PA imports repo in Vercel, adds DATABASE_URL env there.
6. Deploy, compare site numbers vs space side by side. Fix mismatches before calling done.
7. Alpaca scan script: all symbols daily bars, compute ADR/RS/adrdv5, compare top 10 vs TradingView scan. Switch primary only if match or better.

## PA clicks tomorrow
- Vercel: import market-leaders repo, paste DATABASE_URL from Neon console.
- Later, only if standalone jobs: Alpaca key and secret into GitHub Actions secrets. Not needed for v1.

## Risks to check first
- Space data export completeness. Money Flow done Dec 31.
- Alpaca symbol universe: need full list endpoint, handle delisted and OTC names, ANT history short.
- Public display terms for Alpaca derived data. Check before launch, derived rankings only, no raw feed redistribution.
- Vercel free limits fine for read-only site. Neon free fine.
- Secrets never in repo. .env.local gitignored, verify before first push.

## Open choices for PA
- Site name: Market Leaders. Domain: free vercel.app subdomain.
- Disclaimer line at bottom, plain words.
