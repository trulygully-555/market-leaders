// Standalone backup leaders scan (hybrid fallback, Jan 1 2027).
// Primary path stays: Muse space scan -> daily push. This script only
// runs when the primary push missed (see backup-push.mjs / GitHub Actions).
//
// Universe + market cap: TradingView scanner (free, no key), market cap
// over $500M, common stock, price over $5, 10d avg dollar volume over $40M
// prefilter (a $40M/day name cannot reach the top 10 on adrdv5 math).
// Bars: Alpaca SIP daily bars (free Basic, latest 15 min withheld).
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

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const endArg = opt("--end");           // last bar date to include (default: latest available)
const outPath = opt("--out");

const KEY = process.env.ALPACA_API_KEY_ID, SECRET = process.env.ALPACA_API_SECRET_KEY;
if (!KEY || !SECRET) { console.error("ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY missing"); process.exit(1); }

const themeMap = JSON.parse(readFileSync(new URL("../data/theme-map.json", import.meta.url), "utf8")).themes;

// --- universe from TradingView scanner ---
async function universe() {
  const body = {
    filter: [
      { left: "market_cap_basic", operation: "greater", right: 500_000_000 },
      { left: "type", operation: "equal", right: "stock" },
      { left: "close", operation: "greater", right: 5 },
    ],
    options: { lang: "en" },
    columns: ["name", "close", "market_cap_basic", "average_volume_10d_calc", "subtype"],
    sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
    range: [0, 6000],
  };
  const r = await fetch("https://scanner.tradingview.com/america/scan", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`TradingView scanner HTTP ${r.status}`);
  const j = await r.json();
  const seen = new Set(), out = [];
  for (const row of j.data || []) {
    const [name, close, mcap, avgVol, subtype] = row.d;
    if (subtype !== "common" || !close || !avgVol) continue;
    if (close * avgVol < 40e6) continue;              // liquidity prefilter, see header
    if (seen.has(name)) continue; seen.add(name);
    out.push({ name, mcap });
  }
  return { candidates: out, universeCount: j.totalCount };
}

// --- Alpaca daily bars, chunked ---
async function bars(symbols, start, end) {
  const all = {};
  for (let i = 0; i < symbols.length; i += 100) {
    const chunk = symbols.slice(i, i + 100);
    let pageToken = null, guard = 0;
    do {
      const p = new URLSearchParams({
        symbols: chunk.join(","), timeframe: "1Day", start, feed: "sip",
        adjustment: "raw", limit: "10000",
      });
      if (end) p.set("end", end);
      if (pageToken) p.set("page_token", pageToken);
      const r = await fetch(`https://data.alpaca.markets/v2/stocks/bars?${p}`, {
        headers: { "APCA-API-KEY-ID": KEY, "APCA-API-SECRET-KEY": SECRET },
        redirect: "error",
      });
      if (!r.ok) throw new Error(`Alpaca bars HTTP ${r.status} chunk ${i / 100}`);
      const j = await r.json();
      for (const [sym, bs] of Object.entries(j.bars || {})) (all[sym] ||= []).push(...bs);
      pageToken = j.next_page_token;
    } while (pageToken && ++guard < 10);
  }
  return all;
}

const ret = (closes, n) => closes.length > n ? closes[closes.length - 1] / closes[closes.length - 1 - n] - 1 : null;

function scan(allBars, mcapOf) {
  const spy = (allBars.SPY || []).map(b => b.c);
  if (spy.length < 64) throw new Error(`SPY bars too short: ${spy.length}`);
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
const mcapOf = Object.fromEntries(candidates.map(c => [c.name, c.mcap]));
// 150 calendar days back covers 63 trading days + holidays
const endDate = endArg ? new Date(endArg + "T23:59:59Z") : new Date(Date.now() - 20 * 60 * 1000);
const start = new Date(endDate - 150 * 86400e3).toISOString().slice(0, 10);
const end = endDate.toISOString().slice(0, 10);
const allBars = await bars(["SPY", ...candidates.map(c => c.name)], start, end);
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
    unknownThemes: top10.filter(r => r.theme === "Unclassified").map(r => r.name),
    detail: top10.map(r => ({ name: r.name, score: r._score, mcapM: r._mcapM, shortHistory: !!r._shortHistory })),
    next5: ranked.slice(10, 15).map(r => ({ name: r.name, rs: r.rs, score: r._score, theme: r.theme })),
  },
};
const text = JSON.stringify(result, null, 1);
if (outPath) { writeFileSync(outPath, text + "\n"); console.error(`wrote ${outPath}`); }
console.log(text);
