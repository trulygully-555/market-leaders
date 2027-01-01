// Standalone backup leaders scan (hybrid fallback, Jan 1 2027).
// Primary path stays: Muse space scan -> daily push. This script only
// runs when the primary push missed (see backup-push.mjs / GitHub Actions).
//
// Universe + market cap: TradingView scanner (free, no key). PA's scan is
// every stock, market cap over $500M, ADR > 3, RS > 59, ranked by
// adrdv5 * (RS/50)^2. No other prefilter: no price floor, no dollar-volume
// floor, no subtype filter. Prefilters/caps are crutches that can hide a
// leader; the gates below decide, on bars, for every name in the universe.
// The only universe filter besides market cap is type = stock, which keeps
// ETFs/funds out (they are not stocks). Preferred shares stay in: ADR/REIT
// names are subtype "common" on TradingView, and the only non-common
// subtype over $500M is "preferred" (verified Jan 1 2027: 395 of 4,481);
// those get scanned like everything else and the ADR/RS/score gates decide.
// Symbols Alpaca does not carry return no bars; they are counted in
// meta.symbolsNoBars, never silently dropped. Jan 1 2027 composition of
// 1,691 no-bars: 1,444 OTC foreign ordinaries (ASMLF/TCTZF style, parent
// market cap, no SIP bars exist) + 316 uncarried preferreds; the only
// listed common name with no bars was KBR/I (when-issued). No exchange
// filter is added to hide that: if a name ever gets bars, it gets scanned.
// Universe pages until fetched == totalCount; a short universe throws.
// Bars: Alpaca SIP daily bars (free Basic, latest 15 min withheld),
// fetched in parallel chunks (bounded concurrency, 429 backoff). The whole
// scan makes ~45 chunk requests, far under Alpaca's 200 calls/min.
// Scan math is PA's final definition, exact:
//   ADR% = 100 * (avg last 20 daily high/low - 1), gate ADR > 3
//   RS vs SPY: rs5/rs21/rs63 excess returns, accel = rs5 - rs21/4.2,
//     rawRS = (35*rs5 + 30*rs21 + 20*rs63 + 15*accel)/100,
//     RS = clamp(1,99, 50 + rawRS*150), gate RS > 59
//     (history under 63 bars: rs21 stands in for rs63, flagged)
//   adrdv5 = ((sum last 5 hl2*volume/1e6)/100) * (ADR%*10)
//   score = adrdv5 * (RS/50)^2, top 10
// Themes: data/theme-map.json. Unknown ticker -> "Unclassified", flagged
// in meta.unknownThemes. Never broad-bucketed silently.
//
// Env: ALPACA_API_KEY_ID, ALPACA_API_SECRET_KEY
// Usage: node scripts/backup-scan.mjs [--end YYYY-MM-DD] [--out file.json]
// Prints JSON {asOf, leaders, meta} to stdout (or --out file).
import { readFileSync, writeFileSync } from "fs";

const t0 = Date.now();
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const endArg = opt("--end");           // last bar date to include (default: latest available)
const outPath = opt("--out");

const KEY = process.env.ALPACA_API_KEY_ID, SECRET = process.env.ALPACA_API_SECRET_KEY;
if (!KEY || !SECRET) { console.error("ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY missing"); process.exit(1); }

const themeMap = JSON.parse(readFileSync(new URL("../data/theme-map.json", import.meta.url), "utf8")).themes;

// --- universe from TradingView scanner: every stock over $500M, paged whole ---
const PAGE = 2000;
async function universePage(offset) {
  const body = {
    filter: [
      { left: "market_cap_basic", operation: "greater", right: 500_000_000 },
      { left: "type", operation: "equal", right: "stock" },
    ],
    options: { lang: "en" },
    columns: ["name", "market_cap_basic"],
    sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
    range: [offset, offset + PAGE],
  };
  const r = await fetch("https://scanner.tradingview.com/america/scan", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`TradingView scanner HTTP ${r.status} at offset ${offset}`);
  return r.json();
}

async function universe() {
  const first = await universePage(0);
  const total = first.totalCount;
  if (!total) throw new Error("TradingView scanner returned no totalCount; refusing a partial universe");
  const offsets = [];
  for (let o = PAGE; o < total; o += PAGE) offsets.push(o);
  const pages = [first, ...(await Promise.all(offsets.map(universePage)))];
  const rows = pages.flatMap((p) => p.data || []);
  if (rows.length !== total) {
    throw new Error(`TradingView universe incomplete: fetched ${rows.length} of totalCount ${total}; refusing to scan a partial universe`);
  }
  // Dedupe by symbol, keeping the largest market cap row.
  const byName = new Map();
  for (const row of rows) {
    const [name, mcap] = row.d;
    if (!name || !mcap) continue;
    if (!byName.has(name) || mcap > byName.get(name)) byName.set(name, mcap);
  }
  return { candidates: [...byName].map(([name, mcap]) => ({ name, mcap })), universeCount: total };
}

// --- Alpaca daily bars: parallel chunks, full pagination, 429 backoff ---
const CONCURRENCY = 16;
async function barsChunk(chunk, start, end) {
  const out = {};
  let pageToken = null;
  const seenTokens = new Set();
  do {
    const p = new URLSearchParams({
      symbols: chunk.join(","), timeframe: "1Day", start, feed: "sip",
      adjustment: "raw", limit: "10000",
    });
    if (end) p.set("end", end);
    if (pageToken) p.set("page_token", pageToken);
    let r;
    for (let attempt = 0; ; attempt++) {
      r = await fetch(`https://data.alpaca.markets/v2/stocks/bars?${p}`, {
        headers: { "APCA-API-KEY-ID": KEY, "APCA-API-SECRET-KEY": SECRET },
        redirect: "error",
      });
      if (r.status !== 429 || attempt >= 5) break;
      const wait = Number(r.headers.get("retry-after")) * 1000 || 2 ** attempt * 1000;
      console.error(`Alpaca 429, backing off ${wait}ms (attempt ${attempt + 1})`);
      await new Promise((res) => setTimeout(res, wait));
    }
    if (!r.ok) throw new Error(`Alpaca bars HTTP ${r.status} for chunk starting ${chunk[0]}`);
    const j = await r.json();
    for (const [sym, bs] of Object.entries(j.bars || {})) (out[sym] ||= []).push(...bs);
    pageToken = j.next_page_token;
    if (pageToken && seenTokens.has(pageToken)) throw new Error(`Alpaca pagination token repeated for chunk starting ${chunk[0]}`);
    if (pageToken) seenTokens.add(pageToken);
  } while (pageToken);
  return out;
}

async function bars(symbols, start, end) {
  const chunks = [];
  for (let i = 0; i < symbols.length; i += 100) chunks.push(symbols.slice(i, i + 100));
  const all = {};
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, async () => {
    while (next < chunks.length) {
      const chunk = chunks[next++];
      Object.assign(all, await barsChunk(chunk, start, end));
    }
  }));
  return all;
}

const ret = (closes, n) => closes.length > n ? closes[closes.length - 1] / closes[closes.length - 1 - n] - 1 : null;

function scan(allBars, mcapOf) {
  const spy = (allBars.SPY || []).map(b => b.c);
  if (spy.length < 64) throw new Error(`SPY bars too short: ${spy.length} (need >= 64 for rs63); bar window is wrong, refusing to scan`);
  const spyRet = { 5: ret(spy, 5), 21: ret(spy, 21), 63: ret(spy, 63) };
  const rows = [];
  for (const [sym, bs] of Object.entries(allBars)) {
    if (sym === "SPY" || bs.length < 22) continue;    // need 21d RS + ADR window
    const closes = bs.map(b => b.c);
    const last20 = bs.slice(-20);
    const adrPct = 100 * (last20.reduce((s, b) => s + b.h / b.l, 0) / last20.length - 1);
    if (adrPct <= 3) continue;
    const rs5 = ret(closes, 5) - spyRet[5];
    const rs21 = ret(closes, 21) - spyRet[21];
    const shortHist = closes.length <= 63;
    const rs63 = shortHist ? rs21 : ret(closes, 63) - spyRet[63];
    const accel = rs5 - rs21 / 4.2;
    const rawRS = (35 * rs5 + 30 * rs21 + 20 * rs63 + 15 * accel) / 100;
    const rs = Math.min(99, Math.max(1, 50 + rawRS * 150));
    if (rs <= 59) continue;
    const dollarVol5M = bs.slice(-5).reduce((s, b) => s + ((b.h + b.l) / 2) * b.v / 1e6, 0);
    const adrdv5 = (dollarVol5M / 100) * (adrPct * 10);
    const score = adrdv5 * (rs / 50) ** 2;
    const today = bs[bs.length - 1], prev = bs[bs.length - 2];
    rows.push({
      name: sym,
      theme: themeMap[sym] || "Unclassified",
      rs: +rs.toFixed(1),
      todayPct: +((today.c / prev.c - 1) * 100).toFixed(2),
      weekPct: +(ret(closes, 5) * 100).toFixed(2),
      dollarVolM: +(((today.h + today.l) / 2) * today.v / 1e6).toFixed(1),
      adrPct: +adrPct.toFixed(2),
      _score: Math.round(score), _mcapM: Math.round((mcapOf[sym] || 0) / 1e6),
      ...(shortHist ? { _shortHistory: true } : {}),
    });
  }
  rows.sort((a, b) => b._score - a._score);
  return rows;
}

const { candidates, universeCount } = await universe();
const tUniverse = Date.now();
const mcapOf = Object.fromEntries(candidates.map(c => [c.name, c.mcap]));
// Minimum safe window for 64 trading days: 100 calendar days holds 71-72
// weekdays; the densest holiday stretch (Thanksgiving/Christmas/New Year/
// MLK/Presidents) removes at most 5, leaving >= 66 trading days. SPY bar
// count is proven in meta.spyBars and scan() throws if it is under 64.
const endDate = endArg ? new Date(endArg + "T23:59:59Z") : new Date(Date.now() - 20 * 60 * 1000);
const start = new Date(endDate - 100 * 86400e3).toISOString().slice(0, 10);
const end = endDate.toISOString().slice(0, 10);
// Alpaca rejects "/" symbols (TradingView preferred form, e.g. JPM/PC);
// "." is Alpaca's class-share form (BRK.B). Uncarried symbols return no bars.
const alpacaSym = (name) => name.replaceAll("/", ".");
const tvNameOf = Object.fromEntries(candidates.map(c => [alpacaSym(c.name), c.name]));
const rawBars = await bars(["SPY", ...candidates.map(c => alpacaSym(c.name))], start, end);
const allBars = {};
for (const [sym, bs] of Object.entries(rawBars)) allBars[tvNameOf[sym] || sym] = bs;
const noBars = candidates.filter(c => !(allBars[c.name]?.length)).map(c => c.name);
const spyBars = allBars.SPY || [];
const lastBarDate = spyBars.length ? spyBars[spyBars.length - 1].t.slice(0, 10) : null;
const ranked = scan(allBars, mcapOf);
const top10 = ranked.slice(0, 10);
const result = {
  asOf: new Date().toISOString(),
  lastBarDate,
  leaders: top10.map(({ _score, _mcapM, _shortHistory, ...r }) => r),
  meta: {
    source: "backup-alpaca",
    universeOver500M: universeCount,
    candidatesScanned: candidates.length,
    passedGates: ranked.length,
    spyBars: spyBars.length,
    symbolsNoBars: noBars.length,
    unknownThemes: top10.filter(r => r.theme === "Unclassified").map(r => r.name),
    detail: top10.map(r => ({ name: r.name, score: r._score, mcapM: r._mcapM, shortHistory: !!r._shortHistory })),
    next5: ranked.slice(10, 15).map(r => ({ name: r.name, rs: r.rs, score: r._score, theme: r.theme })),
  },
};
console.error(`scan: universe ${universeCount} (${((tUniverse - t0) / 1000).toFixed(1)}s), candidates ${candidates.length}, noBars ${noBars.length}, SPY bars ${spyBars.length} from ${start}, passed ${ranked.length}, total ${((Date.now() - t0) / 1000).toFixed(1)}s`);
const text = JSON.stringify(result, null, 1);
if (outPath) { writeFileSync(outPath, text + "\n"); console.error(`wrote ${outPath}`); }
console.log(text);
