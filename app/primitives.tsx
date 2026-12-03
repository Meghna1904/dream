import type { ReactNode } from "react";
import { printDate, titleOf, type Entry } from "./model";
import { Icon } from "./ornaments";

export function IndexRow({ entry, onOpen }: { entry: Entry; onOpen: () => void }) {
  return <button className="index-row" onClick={onOpen}>
    <time dateTime={entry.date || undefined}>{printDate(entry.date, { day: "numeric", month: "short" })}</time>
    <span className="row-title">{titleOf(entry)}</span>
    <span className="row-motif">{entry.themes[0] || (entry.fragment ? "Fragment" : "")}</span>
    {entry.favourite ? <Icon name="bookmark" size={16}/> : <Icon name="arrow" size={17}/>}
  </button>;
}

export function ScreenTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="screen-title"><h1 tabIndex={-1}>{title}</h1>{children && <p>{children}</p>}</header>;
}
