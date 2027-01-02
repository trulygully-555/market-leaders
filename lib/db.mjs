import { neon } from "@neondatabase/serverless";

// Fail loudly. No seed fallback: serving stale seed.json as if it were live
// data masks a dead database. data/seed.json is only a push input / dev
// fixture for scripts/push-data.mjs; it is never read at runtime.
const KINDS = ["bootstrap", "insider", "moneyflow"];

let sql = null; // module-scope client, reused across requests in one instance
function client() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set; refusing to serve seed data as live");
  }
  sql ??= neon(process.env.DATABASE_URL);
  return sql;
}

export async function getData() {
  let rows;
  try {
    // distinct on + PK (kind, as_of): latest row per kind via the index,
    // no seq scan as snapshots accumulate.
    rows = await client()`select distinct on (kind) kind, payload from snapshots order by kind, as_of desc`;
  } catch (e) {
    console.error("getData: Neon query failed:", e);
    throw new Error(`Market Leaders data unavailable: Neon query failed (${e.message})`);
  }
  const out = {};
  for (const r of rows) out[r.kind] = r.payload;
  const missing = KINDS.filter((k) => !(k in out));
  if (missing.length) {
    const msg = `Market Leaders data unavailable: no snapshot rows for ${missing.join(", ")}; refusing to serve seed data as live`;
    console.error("getData:", msg);
    throw new Error(msg);
  }
  return out;
}
