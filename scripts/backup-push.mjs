// Hybrid fallback push: only acts if the primary daily push missed.
// Primary: Muse space scan -> push weekdays 17:10 ET, Sat 11:20 ET.
// This script (GitHub Actions, after primary window):
//   1. Reads latest bootstrap snapshot from Neon.
//   2. If its as_of is already today (ET), exits no-op. Primary won.
//   3. Else runs scripts/backup-scan.mjs (Alpaca), replaces liquidLeaders
//      in the carried payload, stamps asOf now, flags source backup-alpaca.
//      Verdict, breadth, theme board, candidates are carried unchanged
//      from the last space payload. No judgment is invented in code.
//      Insider and money flow rows in Neon are not touched; their own
//      dates/stale flags keep rendering.
// Env: DATABASE_URL, ALPACA_API_KEY_ID, ALPACA_API_SECRET_KEY
// Usage: node scripts/backup-push.mjs [--dry-run] [--force]
import { neon } from "@neondatabase/serverless";
import { execFileSync } from "child_process";

const dryRun = process.argv.includes("--dry-run");
const force = process.argv.includes("--force");
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL missing"); process.exit(1); }
const sql = neon(process.env.DATABASE_URL);

const etDate = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);
const todayET = etDate(new Date());

const rows = await sql`select as_of, payload from snapshots where kind = 'bootstrap' order by as_of desc limit 1`;
const latest = rows[0] || null;
const latestDateET = latest ? etDate(new Date(latest.as_of)) : null;
console.log(`latest bootstrap as_of: ${latest?.as_of ?? "none"} (ET date ${latestDateET}), today ET ${todayET}`);

if (latest && latestDateET === todayET && !force) {
  console.log("Primary push already landed today. Backup no-op.");
  process.exit(0);
}
// Fail loudly: no seed fallback. Carrying a stale seed verdict forward as a
// fresh backup snapshot would mask an empty/broken Neon.
if (!latest?.payload) { console.error("No bootstrap snapshot in Neon to carry forward; refusing seed fallback. Run the primary push (scripts/push-data.mjs) first."); process.exit(1); }
if (dryRun) { console.log("Dry run: would run backup scan and upsert bootstrap."); process.exit(0); }

const scanOut = execFileSync("node", ["scripts/backup-scan.mjs"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const scan = JSON.parse(scanOut.slice(scanOut.indexOf("{")));
if (!scan.leaders?.length) { console.error("Backup scan returned no leaders; not pushing."); process.exit(1); }

const base = latest.payload;
const now = new Date().toISOString();
const payload = structuredClone(base);
payload.asOf = now;
payload.snapshot.asOf = now;
payload.snapshot.liquidLeaders = scan.leaders;
payload.snapshot.source = "backup-alpaca";
payload.snapshot.backup = {
  ranAt: now, lastBarDate: scan.lastBarDate,
  verdictCarriedFrom: base.snapshot?.asOf || base.asOf || null,
  unknownThemes: scan.meta.unknownThemes,
};
payload.snapshot.migration = `backup scan, verdict carried from ${String(base.snapshot?.asOf || "").slice(0, 10)}`;
// One history entry per ET day: repeated backup runs replace today's
// entry instead of growing the payload (and every render) without bound.
payload.history = [
  { createdAt: now, verdict: payload.snapshot.verdict?.call || "" },
  ...(payload.history || []).filter((h) => etDate(new Date(h.createdAt)) !== todayET),
];

await sql`insert into snapshots (kind, as_of, payload) values ('bootstrap', ${now}, ${JSON.stringify(payload)}::jsonb)
  on conflict (kind, as_of) do update set payload = excluded.payload, created_at = now()`;
console.log(`Backup bootstrap upserted ${now}; leaders: ${scan.leaders.map(l => l.name).join(", ")}`);
if (scan.meta.unknownThemes.length) console.log(`Unclassified themes (add to data/theme-map.json): ${scan.meta.unknownThemes.join(", ")}`);
