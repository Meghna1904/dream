"use client";

import { useState } from "react";
import { IndexRow, ScreenTitle } from "./primitives";
import { localDate, printDate, type Entry } from "./model";
import { Icon, Spark } from "./ornaments";

type EntryView = { entries: Entry[]; loading: boolean; onOpen: (id: string) => void };

export function Archive({ entries, loading, onOpen, onWrite }: EntryView & { onWrite: () => void }) {
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState("");
  const [filter, setFilter] = useState("all");
  const [calendar, setCalendar] = useState(false);
  const [month, setMonth] = useState((entries.find(entry => entry.date)?.date || localDate()).slice(0, 7));
  const [day, setDay] = useState("");
  const themes = [...new Set(entries.flatMap(entry => entry.themes))].sort();
  const results = entries.filter(entry =>
    [entry.title, entry.body, ...entry.themes, entry.details?.label, entry.details?.time, entry.details?.analysis, entry.details?.reflection,
      ...(entry.details?.scenes ?? []).flatMap(scene => [scene.heading, scene.body]), ...Object.values(entry.details?.observations ?? {}),
    ].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    (!theme || entry.themes.includes(theme)) && (filter !== "favourites" || entry.favourite) &&
    (filter !== "fragments" || entry.fragment) && (!calendar || (day ? entry.date === day : entry.date.startsWith(month))));
  const index = new Map<string, Entry[]>();
  for (const entry of results) {
    const group = entry.date.slice(0, 7);
    index.set(group, [...(index.get(group) ?? []), entry]);
  }

  function shiftMonth(step: number) {
    const date = new Date(month + "-01T12:00:00");
    date.setMonth(date.getMonth() + step);
    setMonth(date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0"));
    setDay("");
  }

  const firstDay = new Date(month + "-01T12:00:00");
  const leading = (firstDay.getDay() + 6) % 7;
  const days = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();

  return <section className="secondary">
    <ScreenTitle title="The archive">An index of remembered dreams.</ScreenTitle>
    <div className="archive-controls">
      <label className="search-field"><Icon name="search"/><span className="sr-only">Search dreams</span><input type="search" placeholder="Search dreams" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <label><span className="sr-only">Theme</span><select value={theme} onChange={e => setTheme(e.target.value)}><option value="">All themes</option>{themes.map(name => <option key={name}>{name}</option>)}</select></label>
      <label><span className="sr-only">Entry type</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All entries</option><option value="favourites">Bookmarked</option><option value="fragments">Fragments</option></select></label>
      <button className="button quiet" aria-pressed={calendar} onClick={() => setCalendar(!calendar)}><Icon name={calendar ? "list" : "calendar"}/>{calendar ? "Index" : "Calendar"}</button>
    </div>
    {calendar && <div className="calendar">
      <div className="calendar-heading"><button className="text-button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><Icon name="left"/></button><h2>{printDate(month + "-01", { month: "long", year: "numeric" })}</h2><button className="text-button" aria-label="Next month" onClick={() => shiftMonth(1)}><Icon name="right"/></button></div>
      <div className="calendar-grid">
        {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(label => <span key={label}>{label}</span>)}
        {Array.from({ length: leading }, (_, i) => <span key={i}/>)}
        {Array.from({ length: days }, (_, i) => {
          const date = month + "-" + String(i + 1).padStart(2, "0");
          const count = entries.filter(entry => entry.date === date).length;
          return <button key={date} type="button" className={count ? "has-dream" : ""} aria-pressed={day === date} aria-label={printDate(date, { day: "numeric", month: "long" }) + ", " + count + (count === 1 ? " entry" : " entries")} onClick={() => setDay(day === date ? "" : date)}>{i + 1}{count > 0 && <Spark size={8}/>}</button>;
        })}
      </div>
    </div>}
    {!results.length && <div className="empty"><p>{loading ? "Opening your archive…" : entries.length ? "No dreams match this selection." : "Your archive is empty."}</p>{!loading && !entries.length && <button className="button primary" onClick={onWrite}>Write a dream</button>}</div>}
    {[...index].map(([key, group]) => <section className="index-group" key={key}><h2>{printDate(key && key + "-01", { month: "long", year: "numeric" })}</h2>{group.map(entry => <IndexRow key={entry.id} entry={entry} onOpen={() => onOpen(entry.id)}/>)}</section>)}
  </section>;
}

const anchorPoints = [[50,14], [75,29], [72,68], [49,82], [25,66], [26,32], [50,47]];

export function Connections({ entries, loading, onOpen }: EntryView) {
  const [mode, setMode] = useState<"map" | "list">("map");
  const [selected, select] = useState("");
  const tags = new Map<string, Set<string>>();
  for (const entry of entries) {
    for (const label of entry.themes) {
      const name = label.toLocaleLowerCase();
      const matches = tags.get(name) ?? new Set<string>();
      tags.set(name, matches.add(entry.id));
    }
  }
  const recurring = [...tags.entries()].filter(([, matches]) => matches.size > 1).sort((a, b) => b[1].size - a[1].size);
  const map = recurring.slice(0, anchorPoints.length);
  const display = (name: string) => entries.flatMap(entry => entry.themes).find(theme => theme.toLocaleLowerCase() === name) ?? name;
  const active = selected || recurring[0]?.[0];
  const matches = entries.filter(entry => active && tags.get(active)?.has(entry.id));
  const links = map.flatMap(([name, ids], i) => map.slice(i + 1).flatMap(([other, otherIds], j) =>
    [...ids].some(id => otherIds.has(id)) ? [{ from: i, to: i + j + 1, active: active === name || active === other }] : []));

  return <section className="secondary patterns">
    <ScreenTitle title="Dream constellations">Follow the themes that return across your dreams.</ScreenTitle>
    {recurring.length ? <>
      <div className="map-toolbar" aria-label="Theme view"><button className="button quiet" aria-pressed={mode === "map"} onClick={() => { setMode("map"); if (!map.some(([name]) => name === active)) select(map[0][0]); }}><Icon name="stars"/> Constellation</button><button className="button quiet" aria-pressed={mode === "list"} onClick={() => setMode("list")}><Icon name="list"/> Theme list</button></div>
      {mode === "map" ? <>
        <figure className="constellation" aria-label="Recurring themes connected when they appear in the same dream">
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            {links.map(link => <line key={link.from + "-" + link.to} className={link.active ? "bright" : ""} x1={anchorPoints[link.from][0]} y1={anchorPoints[link.from][1]} x2={anchorPoints[link.to][0]} y2={anchorPoints[link.to][1]}/>)}
          </svg>
          {map.map(([name], i) => <button type="button" key={name} className="star-node" style={{ left: anchorPoints[i][0] + "%", top: anchorPoints[i][1] + "%" }} aria-pressed={active === name} onClick={() => select(name)}><Spark size={active === name ? 22 : 16}/><span>{display(name)}</span></button>)}
        </figure>
        {recurring.length > map.length && <p className="privacy-note">The constellation shows the seven most frequent themes. The list includes every recurring theme.</p>}
      </> : <div className="theme-list">{recurring.map(([name, ids]) => <button className="index-row theme-row" key={name} aria-pressed={active === name} onClick={() => select(name)}><span className="row-title">{display(name)}</span><span>{ids.size} dreams</span><Icon name="arrow" size={17}/></button>)}</div>}
      {active && <section className="index-group"><h2>{display(active)}</h2>{matches.map(entry => <IndexRow key={entry.id} entry={entry} onOpen={() => onOpen(entry.id)}/>)}</section>}
    </> : <p className="empty">{loading ? "Reading your journal…" : "A theme appears here when it’s included in two or more dreams."}</p>}
  </section>;
}
