// Server-side HTML rendering, no framework, no client bundle.
// Tabs/sort/theme are ~1.5KB of inline script at the bottom. Next.js shipped
// 103KB of JS for this page even with zero client components; that was the
// root cause, so the framework is gone. Markup/classes match the space.
const e = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtPct = (v) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
const cls = (v) => (v >= 0 ? "pos" : "neg");
const fmtVol = (m) => (m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${Math.round(m)}M`);
const fmtBig = (iso) => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", "") : "—";
const fmtShort = (iso) => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

function leaders(rows) {
  const cols = [["Rank", ""], ["Name", ""], ["Theme", "theme-col"], ["RS", "r"], ["Today", "r"], ["Week", "r"], ["Dollar vol", "r"], ["ADR%", "r"]];
  const head = cols.map(([label, c]) => `<th class="${c}"><button data-sort>${label} ↕</button></th>`).join("");
  const body = rows.map((r, i) => `<tr>
      <td class="rank" data-v="${i + 1}">${i + 1}</td>
      <td class="ticker" data-v="${e(r.name)}">${e(r.name)}<span class="theme-under">${e(r.theme)}</span></td>
      <td class="dim theme-col" data-v="${e(r.theme)}">${e(r.theme)}</td>
      <td class="r" data-v="${r.rs}"><b>${Math.round(r.rs)}</b></td>
      <td class="r ${cls(r.todayPct)}" data-v="${r.todayPct}">${fmtPct(r.todayPct)}</td>
      <td class="r ${cls(r.weekPct)}" data-v="${r.weekPct}">${fmtPct(r.weekPct)}</td>
      <td class="r" data-v="${r.dollarVolM}">${fmtVol(r.dollarVolM)}</td>
      <td class="r" data-v="${r.adrPct}">${r.adrPct.toFixed(1)}</td>
    </tr>`).join("");
  return `<div class="scroll"><table data-sortable><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
  <div class="tickers-row">${rows.map((r) => e(r.name)).join(", ")}</div>`;
}

function strip(data, top) {
  const b = data.bootstrap, i = data.insider, m = data.moneyflow;
  return `<div class="strip${top ? " top" : ""}">
    <div><div class="lab">Market + Liquid leaders</div><div class="val">${fmtShort(b.snapshot.asOf)}</div></div>
    <div><div class="lab">Insider flow</div><div class="val">scanned ${fmtShort(i.asOf)}</div><div class="sub">latest filing ${e(i.latestFiled)}</div></div>
    <div><div class="lab">Money flow</div><div class="val">${e(m.asOfLabel)}${m.stale ? '<span class="stale-t"> · stale</span>' : ""}</div><div class="sub">next ${e(m.nextUpdateLabel)}</div></div>
  </div>`;
}

function today(data) {
  const b = data.bootstrap, s = b.snapshot, v = s.verdict, t = s.tiers, tot = t.leading + t.mediocre + t.lagging;
  const dialCols = ["var(--coral)", "var(--amber)", "var(--amber)", "var(--teal)", "var(--teal)"];
  const dialLabs = ["Stand down", "Reduced", "Selective", "Normal", "Press"];
  const groups = [["Long these", "pos", (r) => r.action.startsWith("Long")], ["Short weak names here", "neg", (r) => r.action.startsWith("Short")], ["Avoid / wait", "acc", (r) => r.action === "Avoid"]];
  const flips = (v.flipsUp || v.flipsDown) ? `<div class="flips">
          <div><h3 class="pos">Upgrade if</h3><ul>${(v.flipsUp || []).map((x) => `<li>${e(x)}</li>`).join("")}</ul></div>
          <div><h3 class="neg">Downgrade if</h3><ul>${(v.flipsDown || []).map((x) => `<li>${e(x)}</li>`).join("")}</ul></div>
        </div>` : "";
  const cands = s.themeCandidates?.length > 0 ? `<section class="sec">
      <div class="sec-title"><h2 class="tick">New theme candidates</h2></div>
      <div class="cands">${s.themeCandidates.map((c) => `<div class="cand">
        <span class="g">${e(c.group)}</span><span class="chip amber">New</span>
        <div class="meta">${c.moverCount} movers · median today ${fmtPct(c.medianToday)} · week ${fmtPct(c.medianWeek)}</div>
        <div class="movers">${c.movers.map((m) => `<div><span class="ticker">${e(m.name)}</span> <span class="${cls(m.todayPct)}">${fmtPct(m.todayPct)}</span> <span class="dim">${m.relVol}x vol</span></div>`).join("")}</div>
      </div>`).join("")}</div>
    </section>` : "";
  const board = groups.map(([title, tone, f]) => {
    const rows = v.board.filter(f);
    return `<div>
          <h3 class="${tone}">${title} <span>${rows.length}</span></h3>
          ${rows.length === 0 ? '<div class="dim" style="padding:14px 0;font-size:13px">None today.</div>' : ""}
          ${rows.map((r) => `<div class="item">
            <span class="t">${e(r.theme)}</span>
            <span class="chip ${r.action === "Long" ? "teal" : r.action === "Long name only" ? "sky" : r.action === "Avoid" ? "amber" : "coral"}">${e(r.action)}</span>
            <div class="names">${e(r.names.join(" · ") || "—")}</div>
          </div>`).join("")}
        </div>`;
  }).join("");
  const history = b.history?.length > 0 ? `<section class="sec">
      <details><summary>Recent scans (${b.history.length})</summary>
        ${b.history.map((h) => `<div class="hrow"><span>${fmtBig(h.createdAt)}</span><span>${e(h.verdict)}</span></div>`).join("")}
      </details>
    </section>` : "";
  return `
    <div class="fresh">
      <div class="eyebrow">Last update</div>
      <div class="bigdate">${fmtBig(s.asOf)}</div>
      <div class="status"><span class="dot"></span><span>Fresh. Next run after the close.</span></div>
      <div class="next">Next scheduled update: weekdays 4:20 PM after close</div>
    </div>
    ${strip(data, true)}
    <div class="hero">
      <h1>Current market view</h1>
      <div class="herochip"><span>${s.intraday ? "Intraday" : "Close scan"}</span><span>${s.universe} names</span></div>
    </div>
    <div class="cards">
      <section class="card dir">
        <div class="eyebrow acc">Direction — ${e(v.direction)}</div>
        <div class="call">${e(v.call)}</div>
        <div class="plain">${e(v.plain)}</div>
        ${v.headline ? `<div class="headline">${e(v.headline)}</div>` : ""}
        <div class="dial">
          <div class="row"><span>Exposure dial</span><span>${e(v.exposure)}</span></div>
          <div class="segs">${dialCols.map((c, i) => `<i${i <= (v.exposureLevel ?? 2) ? ` style="background:${c}"` : ""}></i>`).join("")}</div>
          <div class="labs">${dialLabs.map((l, i) => `<span${i === (v.exposureLevel ?? 2) ? ' class="on"' : ""}>${l}</span>`).join("")}</div>
        </div>
      </section>
      <section class="card br">
        <div class="eyebrow">Breadth</div>
        <div class="tierbar">
          <i style="width:${t.leading / tot * 100}%;background:var(--teal)"></i>
          <i style="width:${t.mediocre / tot * 100}%;background:var(--amber)"></i>
          <i style="width:${t.lagging / tot * 100}%;background:var(--coral)"></i>
        </div>
        <div class="tierlabs"><span class="pos">${t.leading} leading</span><span class="acc">${t.mediocre} mediocre</span><span class="neg">${t.lagging} lagging</span></div>
        <div class="bstats">${s.pctAboveRising9}% above rising 9 EMA · ${Math.round(s.pctAboveRising21)}% above rising 21 EMA · ${s.universe} names${s.migration ? ` · migration: ${e(s.migration)}` : ""}</div>
        ${flips}
      </section>
    </div>
    <section class="sec">
      <div class="sec-title"><h2 class="tick">Liquid leaders</h2><span class="meta">Top 10 · Cap &gt; $500M · ADR &gt; 3% · RS &gt; 59</span></div>
      <div class="subline">${s.intraday ? "Intraday" : "Close scan"} · ${fmtBig(s.asOf)}</div>
      <div style="margin-top:16px">${leaders(s.liquidLeaders)}</div>
    </section>
    ${cands}
    <section class="sec">
      <div class="sec-title"><h2 class="tick">Long / short by theme</h2><span class="meta">Theme by theme, with names</span></div>
      <div class="board">${board}</div>
    </section>
    ${history}`;
}

function insider(data) {
  const d = data.insider;
  const badgeCols = ["var(--accent)", "var(--teal)", "var(--sky)", "var(--violet)", "var(--amber)"];
  const cal = {};
  (d.calendar || []).forEach((c) => { cal[c.date] = c; });
  // Month comes from the data (latest filing month), never hardcoded:
  // a fixed Dec 2026 calendar would silently lie from January on.
  const anchor = (d.calendar || []).map((c) => c.date).sort().pop() || d.latestFiled || d.asOf.slice(0, 10);
  const [cy, cm] = anchor.slice(0, 7).split("-").map(Number);
  const monthLabel = new Date(Date.UTC(cy, cm - 1, 1)).toLocaleString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
  const startDow = new Date(Date.UTC(cy, cm - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(cy, cm, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  const rank = d.ranking.map((r, i) => `<div class="rankrow${i === 0 ? " first" : ""}">
        <div class="rnum${i < 3 ? " top" : ""}">${i + 1}</div>
        <div class="badge${r.ticker.length > 3 ? " small" : ""}" style="background:${badgeCols[i % badgeCols.length]}">${e(r.ticker)}</div>
        <div class="rbody">
          <span class="rtick">${e(r.ticker)}</span>
          <span class="vchip ${r.verdict === "Buyable now" ? "teal" : r.verdict === "Watch pullback" ? "amber" : r.verdict === "Too late" ? "coral" : "dimc"}">${e(r.verdict)}</span>
          <div class="rsub"><b>${e(r.reason)}</b> · ${e(r.issuer)}</div>
          <div class="rsub">Filed ${e(r.latestFiledDate)} · <span class="${cls(r.pctVsInsider)}">${fmtPct(r.pctVsInsider * 100)}</span> vs insider price</div>
        </div>
        <div class="score"><b${r.score >= 40 ? ' class="pos"' : ""}>${r.score}</b><span>Score / 100</span></div>
      </div>`).join("");
  const calHtml = cells.map((day) => {
    if (!day) return '<div class="day blank"></div>';
    const key = `${cy}-${String(cm).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const c = cal[key];
    const style = c?.filed ? ` style="background:color-mix(in srgb, var(--teal) ${Math.min(52, 14 + c.filed * 12)}%, transparent)"` : "";
    return `<div class="day"${style}>${day}${c?.filed > 0 ? `<div class="cnt">${c.filed}</div>` : ""}</div>`;
  }).join("");
  return `
    ${strip(data)}
    <div class="fresh">
      <div class="eyebrow">Last scan</div>
      <div class="bigdate">${fmtBig(d.asOf)}</div>
      <div class="status"><span class="dot"></span><span>Prices as of ${e(d.priceAsOf)} · latest filing ${e(d.latestFiled)} · ${d.stats.alertCount} alerts · ${d.stats.universeTotal} names watched</span></div>
    </div>
    <section class="panel"><div class="inner">
      <div class="eyebrow acc">Best buy to follow today</div>
      <h2 class="big2">Top 10 rankings</h2>
      <div class="expl">Score 0–100: insider signal plus stock buyability, faded by age. Higher is the better buy to follow now.</div>
      <div class="ranklist">${rank}</div>
    </div></section>
    <section class="sec">
      <div class="sec-title"><h2 class="tick">Alert calendar</h2><span class="meta">${monthLabel} · filed</span></div>
      <div class="cal">
        ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((x) => `<div class="dow">${x}</div>`).join("")}
        ${calHtml}
      </div>
    </section>`;
}

function flowCol(col, tone) {
  return `<div class="mcol">
    <h3 class="tick">${e(col.title)}</h3>
    <div class="big3 ${tone}">${e(col.big)}</div>
    ${col.sub ? `<div class="sub">${e(col.sub)}</div>` : ""}
    <ul>${col.rows.map((r) => `<li>
      <span class="tk">${e(r.ticker)}</span><span class="nm">${e(r.name)}</span>
      <span class="amt ${r.positive == null ? tone : r.positive ? "pos" : "neg"}">${e(r.amount)}</span>
    </li>`).join("")}</ul>
    ${col.note ? `<div class="note">${e(col.note)}</div>` : ""}
  </div>`;
}

function money(data) {
  const m = data.moneyflow;
  return `
    ${strip(data)}
    <div class="fresh">
      <div class="eyebrow">Last update — data as of</div>
      <div class="bigdate">${e(m.asOfLabel)}</div>
      <div class="status"><span class="dot${m.stale ? " stale" : ""}"></span><span${m.stale ? ' class="stale-t"' : ""}>${m.stale ? e(m.staleText) : "Fresh."} Next update ${e(m.nextUpdateLabel)}.</span></div>
    </div>
    <section class="verdict">
      <div class="hl">${e(m.verdict.headline)}</div>
      ${m.verdict.body ? `<div class="bd">${e(m.verdict.body)}</div>` : ""}
      <div class="why"><b style="color:var(--text)">Why:</b> proven — ${e(m.verdict.why.proven)} Estimated — ${e(m.verdict.why.estimated)} Unknown — ${e(m.verdict.why.unknown)}</div>
    </section>
    <div class="mcols">
      ${flowCol(m.moneyIn, "pos")}
      ${flowCol(m.moneyOut, "neg")}
      ${flowCol(m.sharpMoney, "")}
    </div>`;
}

const CLIENT_JS = `
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{
  document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("on",x===b));
  document.querySelectorAll("[data-panel]").forEach(p=>p.hidden=p.dataset.panel!==b.dataset.tab);
});
document.querySelectorAll("[data-theme-btn]").forEach(b=>b.onclick=()=>{
  document.documentElement.dataset.theme=b.dataset.themeBtn;
  localStorage.setItem("ml-theme",b.dataset.themeBtn);
  document.querySelectorAll("[data-theme-btn]").forEach(x=>x.classList.toggle("on",x===b));
});
(function(){var t=document.documentElement.dataset.theme||"dark";
  document.querySelectorAll("[data-theme-btn]").forEach(x=>x.classList.toggle("on",x.dataset.themeBtn===t));})();
document.querySelectorAll("table[data-sortable]").forEach(function(table){
  var dir={};
  table.querySelectorAll("th button[data-sort]").forEach(function(btn,ci){
    btn.onclick=function(){
      dir[ci]=dir[ci]===-1?1:-1;
      var tbody=table.tBodies[0];
      var rows=[].slice.call(tbody.rows);
      rows.sort(function(a,b){
        var x=a.cells[ci].dataset.v,y=b.cells[ci].dataset.v;
        var nx=parseFloat(x),ny=parseFloat(y);
        var c=(isNaN(nx)||isNaN(ny))?String(x).localeCompare(String(y)):nx-ny;
        return c*dir[ci];
      });
      rows.forEach(function(r){tbody.appendChild(r);});
      table.querySelectorAll("th button").forEach(function(x){
        x.classList.toggle("on",x===btn);
        x.textContent=x.textContent.replace(/ [↑↓↕]$/,"")+(x===btn?(dir[ci]>0?" ↑":" ↓"):" ↕");
      });
    };
  });
});`;

const THEME_INIT = `try{var t=localStorage.getItem("ml-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}`;

export function renderPage(data) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Market Leaders</title>
<meta name="description" content="Liquid leaders, insider flow, money flow. Updated daily after the close.">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/globals.css">
<script>${THEME_INIT}</script>
</head>
<body>
<main>
    <header>
      <div class="wordmark tick">Market Leaders</div>
      <div class="toggle">
        <button data-theme-btn="light">light</button><button data-theme-btn="dark" class="on">dark</button>
      </div>
    </header>
    <nav class="tabs"><button data-tab="today" class="on">Today</button><button data-tab="insider">Insider Flow</button><button data-tab="money">Money Flow</button></nav>
    <div data-panel="today">${today(data)}</div>
    <div data-panel="insider" hidden>${insider(data)}</div>
    <div data-panel="money" hidden>${money(data)}</div>
</main>
<script>${CLIENT_JS}</script>
</body>
</html>`;
}
