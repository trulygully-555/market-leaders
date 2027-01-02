// One serverless function. Reads latest Neon snapshots, renders HTML.
// Fail loudly: getData throws on DB failure or missing kinds, and that
// becomes a plain 500 here, never stale seed data dressed as live.
import { getData } from "../lib/db.mjs";
import { renderPage } from "../lib/render.mjs";

export default async function handler(req, res) {
  try {
    const data = await getData();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
    res.status(200).send(renderPage(data));
  } catch (err) {
    console.error("index:", err);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.status(500).send(`Market Leaders data unavailable: ${err.message}`);
  }
}
