"use client";
import { useState, useEffect } from "react";

const fmtPct = v => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
const cls = v => (v >= 0 ? "pos" : "neg");
const fmtVol = m => (m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${Math.round(m)}M`);
const fmtBig = iso => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", "") : "—";
const fmtShort = iso => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

function Leaders({ rows }) {
  const [sort, setSort] = useState(null);
  const cols = [["rank", "Rank", ""], ["name", "Name", ""], ["theme", "Theme", "theme-col"], ["rs", "RS", "r"], ["todayPct", "Today", "r"], ["weekPct", "Week", "r"], ["dollarVolM", "Dollar vol", "r"], ["adrPct", "ADR%", "r"]];
  let list = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  if (sort) list = [...list].sort((a, b) => {
    const x = a[sort.k], y = b[sort.k];
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * sort.d;
  });
  return <><div className="scroll"><table>
    <thead><tr>{cols.map(([k, label, c]) =>
      <th key={k} className={c}><button className={sort?.k === k ? "on" : ""} onClick={() => setSort(s => ({ k, d: s?.k === k ? -s.d : 1 }))}>{label}{sort?.k === k ? (sort.d > 0 ? " ↑" : " ↓") : " ↕"}</button></th>)}</tr></thead>
    <tbody>{list.map(r => <tr key={r.name}>
      <td className="rank">{r.rank}</td>
      <td className="ticker">{r.name}<span className="theme-under">{r.theme}</span></td>
      <td className="dim theme-col">{r.theme}</td>
      <td className="r"><b>{Math.round(r.rs)}</b></td>
      <td className={`r ${cls(r.todayPct)}`}>{fmtPct(r.todayPct)}</td>
      <td className={`r ${cls(r.weekPct)}`}>{fmtPct(r.weekPct)}</td>
      <td className="r">{fmtVol(r.dollarVolM)}</td>
      <td className="r">{r.adrPct.toFixed(1)}</td>
    </tr>)}</tbody></table></div>
  <div className="tickers-row">{rows.map(r => r.name).join(", ")}</div></>;
}

function Strip({ data, top }) {
  const b = data.bootstrap, i = data.insider, m = data.moneyflow;
  return <div className={`strip${top ? " top" : ""}`}>
    <div><div className="lab">Market + Liquid leaders</div><div className="val">{fmtShort(b.snapshot.asOf)}</div></div>
    <div><div className="lab">Insider flow</div><div className="val">scanned {fmtShort(i.asOf)}</div><div className="sub">latest filing {i.latestFiled}</div></div>
    <div><div className="lab">Money flow</div><div className="val">{m.asOfLabel}{m.stale && <span className="stale-t"> · stale</span>}</div><div className="sub">next {m.nextUpdateLabel}</div></div>
  </div>;
}

function Today({ data }) {
  const b = data.bootstrap, s = b.snapshot, v = s.verdict, t = s.tiers, tot = t.leading + t.mediocre + t.lagging;
  const dialCols = ["var(--coral)", "var(--amber)", "var(--amber)", "var(--teal)", "var(--teal)"];
  const dialLabs = ["Stand down", "Reduced", "Selective", "Normal", "Press"];
  const groups = [["Long these", "pos", r => r.action.startsWith("Long")], ["Short weak names here", "neg", r => r.action.startsWith("Short")], ["Avoid / wait", "acc", r => r.action === "Avoid"]];
  return <>
    <div className="fresh">
      <div className="eyebrow">Last update</div>
      <div className="bigdate">{fmtBig(s.asOf)}</div>
      <div className="status"><span className="dot" /><span>Fresh. Next run after the close.</span></div>
      <div className="next">Next scheduled update: weekdays 4:20 PM after close</div>
    </div>
    <Strip data={data} top />
    <div className="hero">
      <h1>Current market view</h1>
      <div className="herochip"><span>{s.intraday ? "Intraday" : "Close scan"}</span><span>{s.universe} names</span></div>
    </div>
    <div className="cards">
      <section className="card dir">
        <div className="eyebrow acc">Direction — {v.direction}</div>
        <div className="call">{v.call}</div>
        <div className="plain">{v.plain}</div>
        {v.headline && <div className="headline">{v.headline}</div>}
        <div className="dial">
          <div className="row"><span>Exposure dial</span><span>{v.exposure}</span></div>
          <div className="segs">{dialCols.map((c, i) => <i key={i} style={i <= (v.exposureLevel ?? 2) ? { background: c } : {}} />)}</div>
          <div className="labs">{dialLabs.map((l, i) => <span key={l} className={i === (v.exposureLevel ?? 2) ? "on" : ""}>{l}</span>)}</div>
        </div>
      </section>
      <section className="card br">
        <div className="eyebrow">Breadth</div>
        <div className="tierbar">
          <i style={{ width: `${t.leading / tot * 100}%`, background: "var(--teal)" }} />
          <i style={{ width: `${t.mediocre / tot * 100}%`, background: "var(--amber)" }} />
          <i style={{ width: `${t.lagging / tot * 100}%`, background: "var(--coral)" }} />
        </div>
        <div className="tierlabs"><span className="pos">{t.leading} leading</span><span className="acc">{t.mediocre} mediocre</span><span className="neg">{t.lagging} lagging</span></div>
        <div className="bstats">{s.pctAboveRising9}% above rising 9 EMA · {Math.round(s.pctAboveRising21)}% above rising 21 EMA · {s.universe} names{s.migration ? ` · migration: ${s.migration}` : ""}</div>
        {(v.flipsUp || v.flipsDown) && <div className="flips">
          <div><h3 className="pos">Upgrade if</h3><ul>{(v.flipsUp || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          <div><h3 className="neg">Downgrade if</h3><ul>{(v.flipsDown || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
        </div>}
      </section>
    </div>
    <section className="sec">
      <div className="sec-title"><h2 className="tick">Liquid leaders</h2><span className="meta">Top 10 · Cap &gt; $500M · ADR &gt; 3% · RS &gt; 59</span></div>
      <div className="subline">{s.intraday ? "Intraday" : "Close scan"} · {fmtBig(s.asOf)}</div>
      <div style={{ marginTop: 16 }}><Leaders rows={s.liquidLeaders} /></div>
    </section>
    {s.themeCandidates?.length > 0 && <section className="sec">
      <div className="sec-title"><h2 className="tick">New theme candidates</h2></div>
      <div className="cands">{s.themeCandidates.map(c => <div key={c.group} className="cand">
        <span className="g">{c.group}</span><span className="chip amber">New</span>
        <div className="meta">{c.moverCount} movers · median today {fmtPct(c.medianToday)} · week {fmtPct(c.medianWeek)}</div>
        <div className="movers">{c.movers.map(m => <div key={m.name}><span className="ticker">{m.name}</span> <span className={cls(m.todayPct)}>{fmtPct(m.todayPct)}</span> <span className="dim">{m.relVol}x vol</span></div>)}</div>
      </div>)}</div>
    </section>}
    <section className="sec">
      <div className="sec-title"><h2 className="tick">Long / short by theme</h2><span className="meta">Theme by theme, with names</span></div>
      <div className="board">{groups.map(([title, tone, f]) => {
        const rows = v.board.filter(f);
        return <div key={title}>
          <h3 className={tone}>{title} <span>{rows.length}</span></h3>
          {rows.length === 0 && <div className="dim" style={{ padding: "14px 0", fontSize: 13 }}>None today.</div>}
          {rows.map((r, i) => <div key={i} className="item">
            <span className="t">{r.theme}</span>
            <span className={`chip ${r.action === "Long" ? "teal" : r.action === "Long name only" ? "sky" : r.action === "Avoid" ? "amber" : "coral"}`}>{r.action}</span>
            <div className="names">{r.names.join(" · ") || "—"}</div>
          </div>)}
        </div>;
      })}</div>
    </section>
    {b.history?.length > 0 && <section className="sec">
      <details><summary>Recent scans ({b.history.length})</summary>
        {b.history.map((h, i) => <div key={i} className="hrow"><span>{fmtBig(h.createdAt)}</span><span>{h.verdict}</span></div>)}
      </details>
    </section>}
  </>;
}

function Insider({ data }) {
  const d = data.insider;
  const badgeCols = ["var(--accent)", "var(--teal)", "var(--sky)", "var(--violet)", "var(--amber)"];
  const cal = {};
  (d.calendar || []).forEach(c => { cal[c.date] = c; });
  const first = new Date(Date.UTC(2026, 11, 1));
  const startDow = first.getUTCDay();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let day = 1; day <= 31; day++) cells.push(day);
  return <>
    <Strip data={data} />
    <div className="fresh">
      <div className="eyebrow">Last scan</div>
      <div className="bigdate">{fmtBig(d.asOf)}</div>
      <div className="status"><span className="dot" /><span>Prices as of {d.priceAsOf} · latest filing {d.latestFiled} · {d.stats.alertCount} alerts · {d.stats.universeTotal} names watched</span></div>
    </div>
    <section className="panel"><div className="inner">
      <div className="eyebrow acc">Best buy to follow today</div>
      <h2 className="big2">Top 10 rankings</h2>
      <div className="expl">Score 0–100: insider signal plus stock buyability, faded by age. Higher is the better buy to follow now.</div>
      <div className="ranklist">{d.ranking.map((r, i) => <div key={r.ticker} className={`rankrow${i === 0 ? " first" : ""}`}>
        <div className={`rnum${i < 3 ? " top" : ""}`}>{i + 1}</div>
        <div className={`badge${r.ticker.length > 3 ? " small" : ""}`} style={{ background: badgeCols[i % badgeCols.length] }}>{r.ticker}</div>
        <div className="rbody">
          <span className="rtick">{r.ticker}</span>
          <span className={`vchip ${r.verdict === "Buyable now" ? "teal" : r.verdict === "Watch pullback" ? "amber" : r.verdict === "Too late" ? "coral" : "dimc"}`}>{r.verdict}</span>
          <div className="rsub"><b>{r.reason}</b> · {r.issuer}</div>
          <div className="rsub">Filed {r.latestFiledDate} · <span className={cls(r.pctVsInsider)}>{fmtPct(r.pctVsInsider * 100)}</span> vs insider price</div>
        </div>
        <div className="score"><b className={r.score >= 40 ? "pos" : ""}>{r.score}</b><span>Score / 100</span></div>
      </div>)}</div>
    </div></section>
    <section className="sec">
      <div className="sec-title"><h2 className="tick">Alert calendar</h2><span className="meta">December 2026 · filed</span></div>
      <div className="cal">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(x => <div key={x} className="dow">{x}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={i} className="day blank" />;
          const key = `2026-12-${String(day).padStart(2, "0")}`;
          const c = cal[key];
          return <div key={i} className="day" style={c?.filed ? { background: `color-mix(in srgb, var(--teal) ${Math.min(52, 14 + c.filed * 12)}%, transparent)` } : {}}>
            {day}{c?.filed > 0 && <div className="cnt">{c.filed}</div>}
          </div>;
        })}
      </div>
    </section>
  </>;
}

function FlowCol({ col, tone }) {
  return <div className="mcol">
    <h3 className="tick">{col.title}</h3>
    <div className={`big3 ${tone}`}>{col.big}</div>
    {col.sub && <div className="sub">{col.sub}</div>}
    <ul>{col.rows.map(r => <li key={r.ticker}>
      <span className="tk">{r.ticker}</span><span className="nm">{r.name}</span>
      <span className={`amt ${r.positive == null ? tone : r.positive ? "pos" : "neg"}`}>{r.amount}</span>
    </li>)}</ul>
    {col.note && <div className="note">{col.note}</div>}
  </div>;
}

function Money({ data }) {
  const m = data.moneyflow;
  return <>
    <Strip data={data} />
    <div className="fresh">
      <div className="eyebrow">Last update — data as of</div>
      <div className="bigdate">{m.asOfLabel}</div>
      <div className="status"><span className={`dot${m.stale ? " stale" : ""}`} /><span className={m.stale ? "stale-t" : ""}>{m.stale ? m.staleText : "Fresh."} Next update {m.nextUpdateLabel}.</span></div>
    </div>
    <section className="verdict">
      <div className="hl">{m.verdict.headline}</div>
      {m.verdict.body && <div className="bd">{m.verdict.body}</div>}
      <div className="why"><b style={{ color: "var(--text)" }}>Why:</b> proven — {m.verdict.why.proven} Estimated — {m.verdict.why.estimated} Unknown — {m.verdict.why.unknown}</div>
    </section>
    <div className="mcols">
      <FlowCol col={m.moneyIn} tone="pos" />
      <FlowCol col={m.moneyOut} tone="neg" />
      <FlowCol col={m.sharpMoney} tone="" />
    </div>
  </>;
}

export default function Tabs({ data }) {
  const [tab, setTab] = useState("today");
  const [theme, setTheme] = useState("dark");
  useEffect(() => {
    const saved = localStorage.getItem("ml-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ml-theme", theme);
  }, [theme]);
  return <main>
    <header>
      <div className="wordmark tick">Market Leaders</div>
      <div className="toggle">
        {["light", "dark"].map(t => <button key={t} className={theme === t ? "on" : ""} onClick={() => setTheme(t)}>{t}</button>)}
      </div>
    </header>
    <nav className="tabs">{[["today", "Today"], ["insider", "Insider Flow"], ["money", "Money Flow"]].map(([k, label]) =>
      <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>)}</nav>
    {tab === "today" && <Today data={data} />}
    {tab === "insider" && <Insider data={data} />}
    {tab === "money" && <Money data={data} />}
  </main>;
}
