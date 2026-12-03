export type IconName = "moon" | "book" | "archive" | "mic" | "stars" | "settings" | "pen" | "arrow" | "left" | "right" | "bookmark" | "search" | "list" | "pause" | "play" | "stop" | "close" | "calendar" | "check" | "upload";

const paths: Record<IconName, React.ReactNode> = {
  moon: <><path d="M15.8 3.4a8.7 8.7 0 1 0 4.8 12.3A8 8 0 0 1 15.8 3.4Z"/><path d="M19 3v5m-2.5-2.5h5"/></>,
  book: <><path d="M12 6v15m0-15C9.6 4 5.7 3.8 3 4.5v14c3-.8 6.3-.2 9 1.5 2.7-1.7 6-2.3 9-1.5v-14c-2.7-.7-6.6-.5-9 1.5Z"/></>,
  archive: <><path d="M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5"/></>,
  mic: <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11v1a6.5 6.5 0 0 0 13 0v-1M12 18.5V22m-3 0h6"/></>,
  stars: <><path d="m5 17 6-11 8 8M5 17l14-3"/><circle cx="5" cy="17" r="2"/><circle cx="11" cy="6" r="2"/><circle cx="19" cy="14" r="2"/></>,
  settings: <><path d="M3 6h18M3 12h18M3 18h18"/><path d="M8 3v6m8 0v6m-6 0v6"/></>,
  pen: <><path d="m4 20 4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Zm10.5-13 3 3"/></>,
  arrow: <path d="M3 12h17m-6-6 6 6-6 6"/>,
  left: <path d="m15 5-7 7 7 7"/>,
  right: <path d="m9 5 7 7-7 7"/>,
  bookmark: <path d="M6.5 4h11v16L12 16l-5.5 4V4Z"/>,
  search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></>,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1"/>,
  pause: <path d="M9 5v14m6-14v14"/>,
  play: <path d="m8 5 11 7-11 7Z"/>,
  stop: <rect x="6" y="6" width="12" height="12" rx="1"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="1"/><path d="M8 3v4m8-4v4M4 10h16"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  upload: <path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>,
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function Spark({ size = 16 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"><path d="M12 1.5c.9 6.4 4.1 9.6 10.5 10.5-6.4.9-9.6 4.1-10.5 10.5C11.1 16.1 7.9 12.9 1.5 12 7.9 11.1 11.1 7.9 12 1.5Z" stroke="currentColor" strokeWidth="1.25"/></svg>;
}

const stars = [[41,27,2],[158,32,3],[171,80,4],[40,94,3],[34,66,1],[64,19,1],[130,15,1],[151,63,1],[131,93,1],[70,116,2],[111,116,1],[155,111,1],[56,54,1],[173,50,1]];

export function Engraving() {
  return <svg className="engraving" aria-hidden="true" viewBox="0 0 210 134" fill="none" stroke="currentColor" strokeWidth=".65">
    <ellipse cx="105" cy="69" rx="66" ry="42" transform="rotate(-26 105 69)" opacity=".65" strokeDasharray="1 4"/>
    <ellipse cx="105" cy="69" rx="74" ry="33" transform="rotate(28 105 69)" opacity=".62"/>
    <path d="M106 24a44 44 0 1 0 49 59c-13 14-36 13-49 0-16-16-16-43 0-59Z" strokeWidth="1.05"/>
    <path d="M99 28C77 34 64 58 70 78c7 26 44 38 67 20-27 12-55-4-56-29-1-17 5-30 18-41Z" opacity=".86"/>
    <path d="m70 57 15-13m-16 21 13-11m-13 19 12-9m-11 17 12-10m-9 17 12-10m-8 15 11-9m-7 13 11-9m-6 13 11-9m-5 11 10-8m-3 10 9-8m-1 8 8-7m1 6 7-7" opacity=".58"/>
    <path d="M110 15v5m-2.5-2.5h5m9 33 2 7 7 2-7 2-2 7-2-7-7-2 7-2 2-7Z" />
    <path d="M98 70v9m-4.5-4.5h9m37-29v13m-6.5-6.5h13" opacity=".85"/>
    {stars.map(([x,y,r]) => <g key={x + ":" + y}>{r > 1 ? <path d={`M${x-r} ${y}h${r*2}m-${r} -${r}v${r*2}`}/> : <circle cx={x} cy={y} r=".85" fill="currentColor" stroke="none"/>}</g>)}
  </svg>;
}
