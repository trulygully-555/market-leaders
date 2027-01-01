import { neon } from "@neondatabase/serverless";
import seed from "../data/seed.json";

export async function getData() {
  if (!process.env.DATABASE_URL) return seed;
  try {
    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`select kind, payload from snapshots where (kind, as_of) in (select kind, max(as_of) from snapshots group by kind)`;
    if (!rows.length) return seed;
    const out = { ...seed };
    for (const r of rows) out[r.kind] = r.payload;
    return out;
  } catch { return seed; }
}
