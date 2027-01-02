// Daily push: export space payloads (getbootstrap, gethome, getmoneyflow)
// into data/seed.json shape {bootstrap, insider, moneyflow}, then run:
//   node --env-file=.env.local scripts/push-data.mjs [seedPath]
// Validates the whole payload, then upserts all three kinds in ONE query.
// Fail loudly: a missing kind, missing asOf, or empty leaders list is a
// broken export, never something to skip or paper over with "now".
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "fs";

const path = process.argv[2] || "data/seed.json";
const data = JSON.parse(readFileSync(path, "utf8"));
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL missing"); process.exit(1); }

const fail = (msg) => { console.error(`push-data: invalid payload: ${msg}`); process.exit(1); };
const KINDS = ["bootstrap", "insider", "moneyflow"];
const rows = KINDS.map((kind) => {
  const p = data[kind];
  if (!p || typeof p !== "object") fail(`${kind} missing`);
  const asOf = p.asOf || p.snapshot?.asOf;
  if (!asOf || Number.isNaN(Date.parse(asOf))) fail(`${kind} has no parseable asOf`);
  return { kind, asOf, payload: p };
});
const leaders = data.bootstrap.snapshot?.liquidLeaders;
if (!Array.isArray(leaders) || leaders.length === 0) fail("bootstrap.snapshot.liquidLeaders empty");
for (const l of leaders) {
  if (!l.name || !l.theme || ![l.rs, l.todayPct, l.weekPct, l.dollarVolM, l.adrPct].every(Number.isFinite))
    fail(`leader row incomplete: ${JSON.stringify(l)}`);
}
if (!data.bootstrap.snapshot?.verdict?.call) fail("bootstrap verdict.call missing");
if (!Array.isArray(data.insider.ranking) || data.insider.ranking.length === 0) fail("insider.ranking empty");
if (!data.moneyflow.verdict?.headline) fail("moneyflow verdict.headline missing");

const sql = neon(process.env.DATABASE_URL);
// One round trip: upsert all three, return latest per kind as proof.
// Table shape is owned by db/schema.sql; if it is missing this throws loud.
const params = rows.flatMap((r) => [r.kind, new Date(r.asOf).toISOString(), JSON.stringify(r.payload)]);
const tuples = rows.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3}::jsonb)`).join(", ");
const latest = await sql.query(
  `insert into snapshots (kind, as_of, payload) values ${tuples}
   on conflict (kind, as_of) do update set payload = excluded.payload, created_at = now()
   returning kind, as_of`,
  params
);
for (const r of latest) console.log(r.kind, new Date(r.as_of).toISOString(), "upserted");
console.log(`leaders: ${leaders.map((l) => l.name).join(", ")}`);
