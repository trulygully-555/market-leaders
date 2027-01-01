"use client";
import { useState } from "react";

const fmtPct = v => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
const cls = v => (v > 0 ? "pos" : v < 0 ? "neg" : "");
const fmtVol = m => (m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${Math.round(m)}M`);
const fmtDate = iso => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "—";

function Leaders({ rows }) {
  const [sort, setSort] = useState(null);
  const cols = [["rank", "Rank"], ["name", "Name"], ["theme", "Theme"], ["rs", "RS"], ["todayPct", "Today %"], ["weekPct", "Week %"], ["dollarVolM", "Dollar vol"], ["adrPct", "ADR%"]];
  let list = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  if (sort) list = [...list].sort((a, b) => {
    const x = a[sort.k], y = b[sort.k];
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * sort.d;
  });
  return <div className="scroll"><table>
    <thead><tr>{cols.map(([k, label]) =>
      <th key={k} onClick={() => setSort(s => ({ k, d: s?.k === k ? -s.d : 1 }))}>{label}{sort?.k === k ? (sort.d > 0 ? " ↑" : " ↓") : ""}</th>)}</tr></thead>
    <tbody>{list.map(r => <tr key={r.name}>
      <td className="dim">{r.rank}</td><td className="ticker">{r.name}</td><td>{r.theme}</td>
      <td>{Math.round(r.rs)}</td><td className={cls(r.todayPct)}>{fmtPct(r.todayPct)}</td>
      <td className={cls(r.weekPct)}>{fmtPct(r.weekPct)}</td><td>{fmtVol(r.dollarVolM)}</td><td>{r.adrPct.toFixed(1)}</td>
    </tr>)}</tbody></table></div>;
}

function Today({ b }) {
  const s = b.snapshot, v = s.verdict;
  return <>
    <div className="grid2">
      <section className="card accent">
        <h2>Direction</h2>
        <div className="big">{v.call}</div>
        <div className="orange">{v.direction} · {v.exposure}</div>
        <p>{v.plain}</p>
      </section>
      <section className="card">
        <h2>Breadth</h2>
        <div className="stats">
          <div><b className="pos">{s.tiers.leading}</b><span>leading</span></div>
          <div><b>{s.tiers.mediocre}</b><span>mediocre</span></div>
          <div><b className="neg">{s.tiers.lagging}</b><span>lagging</span></div>
          <div><b>{s.pctAboveRising9}%</b><span>above rising 9 EMA</span></div>
          <div><b>{s.pctAboveRising21}%</b><span>above rising 21 EMA</span></div>
          <div><b>{s.universe}</b><span>names scanned</span></div>
        </div>
      </section>
    </div>
    {s.themeCandidates?.length > 0 && <section className="card">
      <h2>New theme candidates</h2>
      {s.themeCandidates.map(c => <div key={c.group} className="cand">
        <b className="orange">{c.group}</b> <span className="dim">{c.moverCount} movers · median today {fmtPct(c.medianToday)} · week {fmtPct(c.medianWeek)}</span>
        <div>{c.movers.map(m => <span key={m.name} className="chip">{m.name} <i className={cls(m.todayPct)}>{fmtPct(m.todayPct)}</i> {m.relVol}x vol</span>)}</div>
      </div>)}
    </section>}
    <section className="card">
      <h2>Liquid leaders</h2>
      <Leaders rows={s.liquidLeaders} />
    </section>
    <section className="card">
      <h2>Theme board</h2>
      <div className="scroll"><table>
        <thead><tr><th>Theme</th><th>Action</th><th>Names</th><th>Leading</th><th>Lagging</th></tr></thead>
        <tbody>{v.board.map((r, i) => <tr key={i}>
          <td>{r.theme}</td>
          <td className={r.action.startsWith("Long") ? "pos" : r.action.startsWith("Short") ? "neg" : "dim"}>{r.action}</td>
          <td className="ticker">{r.names.join(" ") || "—"}</td>
          <td>{r.leading}/{r.count}</td><td>{r.lagging}/{r.count}</td>
        </tr>)}</tbody></table></div>
    </section>
  </>;
}

function Insider({ d }) {
  return <>
    <section className="card accent">
      <h2>Insider flow</h2>
      <div className="big">Best buy to follow now</div>
      <div className="dim">Prices as of {d.priceAsOf} · latest filing {d.latestFiled} · {d.stats.alertCount} alerts · {d.stats.universeTotal} names watched</div>
    </section>
    <section className="card"><div className="scroll"><table>
      <thead><tr><th>Score</th><th>Name</th><th>Verdict</th><th>Why</th><th>Filed</th><th>Vs insider</th></tr></thead>
      <tbody>{d.ranking.map(r => <tr key={r.ticker}>
        <td className="orange"><b>{r.score}</b></td>
        <td><span className="ticker">{r.ticker}</span> <span className="dim">{r.issuer}</span></td>
        <td>{r.verdict}</td><td>{r.reason}</td><td className="dim">{r.latestFiledDate}</td>
        <td className={cls(r.pctVsInsider)}>{fmtPct(r.pctVsInsider * 100)}</td>
      </tr>)}</tbody></table></div>
    </section>
    <section className="card">
      <h2>Recent filing days</h2>
      <div>{d.calendar.map(c => <span key={c.date} className="chip">{c.date} · filed {c.filed} · bought {c.bought}</span>)}</div>
    </section>
  </>;
}

function FlowCol({ col, tone }) {
  return <section className="card">
    <h2>{col.title}</h2><div className={`big ${tone}`}>{col.big}</div>
    {col.rows.map(r => <div key={r.ticker} className="flowrow">
      <span className="ticker">{r.ticker}</span><span className="dim grow">{r.name}</span><b className={tone}>{r.amount}</b>
    </div>)}
  </section>;
}

function Money({ m }) {
  return <>
    <section className="card accent">
      <h2>Money flow · {m.flowWindow}</h2>
      <div className="big">{m.verdict.headline}</div>
      {m.stale && <div className="stale">{m.staleText}</div>}
      <div className="why">
        <div><b className="pos">Proven</b> {m.verdict.why.proven}</div>
        <div><b className="orange">Estimated</b> {m.verdict.why.estimated}</div>
        <div><b className="dim">Unknown</b> {m.verdict.why.unknown}</div>
      </div>
    </section>
    <div className="grid3">
      <FlowCol col={m.moneyIn} tone="pos" />
      <FlowCol col={m.moneyOut} tone="neg" />
      <FlowCol col={m.sharpMoney} tone="" />
    </div>
  </>;
}

export default function Tabs({ data }) {
  const [tab, setTab] = useState("today");
  const asOf = tab === "today" ? data.bootstrap.snapshot.asOf
    : tab === "insider" ? data.insider.asOf : data.moneyflow.asOf;
  return <main>
    <header>
      <div className="logo">MARKET<span>LEADERS</span></div>
      <nav>{[["today", "Today"], ["insider", "Insider Flow"], ["money", "Money Flow"]].map(([k, label]) =>
        <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>)}</nav>
    </header>
    <div className="asof">Data as of <b>{fmtDate(asOf)}</b>{tab === "money" && data.moneyflow.stale ? <span className="stale"> · stale {data.moneyflow.staleDays}d</span> : null}</div>
    {tab === "today" && <Today b={data.bootstrap} />}
    {tab === "insider" && <Insider d={data.insider} />}
    {tab === "money" && <Money m={data.moneyflow} />}
    <footer>Updated daily after the close. Not financial advice.</footer>
  </main>;
}
