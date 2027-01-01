// Daily push: export space payloads (getbootstrap, gethome, getmoneyflow)
// into data/seed.json shape {bootstrap, insider, moneyflow}, then run:
//   node --env-file=.env.local scripts/push-data.mjs [seedPath]
// Upserts one row per kind/as_of into Neon snapshots.
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "fs";
const path = process.argv[2] || "data/seed.json";
const data = JSON.parse(readFileSync(path, "utf8"));
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL missing"); process.exit(1); }
const sql = neon(process.env.DATABASE_URL);
await sql`create table if not exists snapshots (kind text not null, as_of timestamptz not null, payload jsonb not null, created_at timestamptz not null default now(), primary key (kind, as_of))`;
for (const kind of ["bootstrap", "insider", "moneyflow"]) {
  const p = data[kind]; if (!p) continue;
  const asOf = p.asOf || p.snapshot?.asOf || new Date().toISOString();
  await sql`insert into snapshots (kind, as_of, payload) values (${kind}, ${asOf}, ${JSON.stringify(p)}::jsonb)
    on conflict (kind, as_of) do update set payload = excluded.payload, created_at = now()`;
  console.log(kind, asOf, "upserted");
}
const rows = await sql`select kind, as_of from snapshots order by kind, as_of desc`;
console.log(rows.map(r => `${r.kind} ${r.as_of}`).join("\n"));
