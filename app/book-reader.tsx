"use client";

import { createContext, forwardRef, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import HTMLFlipBook from "react-pageflip";
import { BOOK_SIZE, bookPages, type BookPage } from "./book-pages";
import { bookActions, bookDate, measureBook } from "./book-measure";
import { EntryImage } from "./journal-images";
import { JournalProse } from "./journal-prose";
import { printDate, titleOf, type Entry, type Preferences } from "./model";
import { Engraving, Icon } from "./ornaments";
import { AudioNote } from "./recorder";

const dateFormat = { month: "long", day: "numeric", year: "numeric" } as const;
type Orientation = "portrait" | "landscape";
type FlipState = "user_fold" | "fold_corner" | "flipping" | "read";

type FlipEngine = {
  getPageCount: () => number;
  getCurrentPageIndex: () => number;
  getOrientation: () => Orientation;
  getState: () => FlipState;
  flipNext: (corner: "bottom") => void;
  flipPrev: (corner: "bottom") => void;
  turnToPage: (page: number) => void;
  update: () => void;
};

type Props = {
  active: boolean;
  target?: string;
  entries: Entry[];
  prefs: Preferences;
  saving: boolean;
  onPlain: (plain: boolean) => void;
  onClose: () => void;
  onWrite: () => void;
  onEdit: (entry: Entry) => void;
  onImages: (entry?: Entry) => void;
  onVoice: (entry: Entry) => void;
  onBookmark: (entry: Entry) => void;
};

type BookView = Omit<Props, "active" | "target" | "entries" | "onClose" | "onPlain"> & {
  pages: BookPage[];
  page: number;
  spread: boolean;
  jump: (page: number) => void;
};
const BookContext = createContext<BookView | null>(null);

function subscribeMotion(callback: () => void) {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

const FlipLeaf = forwardRef<HTMLDivElement, { index: number }>(function FlipLeaf({ index }, ref) {
  return <div ref={ref} className="flip-leaf"><Leaf index={index}/></div>;
});

function Leaf({ index }: { index: number }) {
  const view = useContext(BookContext)!;
  const { pages, page, spread, prefs, jump, onWrite, onEdit, onImages, onVoice, saving, onBookmark } = view;
  const leaf = pages[index];
  if (!leaf) return null;
  const visible = index === page || spread && index === page + 1;
  const nearby = index >= page - 2 && index <= page + 3;
  return <article className={`paper book-leaf book-${leaf.kind}`} inert={!visible} aria-hidden={visible ? undefined : true} aria-label={leaf.kind === "blank" ? undefined : "Page " + (index + 1)}>
    {leaf.kind === "title" && <div className="book-title-print">
      {prefs.engravings && <Engraving/>}
      <h1>{prefs.coverTitle || "Between Worlds"}</h1>
      <p>Volume {prefs.volume || "I"}</p>
      {prefs.owner && <p className="hand">{prefs.owner}</p>}
      {!spread && <button className="text-button" onClick={() => jump(1)}>Open the index <Icon name="right" size={16}/></button>}
    </div>}
    {leaf.kind === "index" && <div className="leaf-scroll" tabIndex={visible ? 0 : undefined} aria-label="Table of contents">
      <h2>Table of contents</h2>
      {leaf.continued && <p className="leaf-continuation">Continued</p>}
      {leaf.items.length ? <ol className="book-index">
        {leaf.items.map(({ entry, page }) => <li key={entry.id}><button onClick={() => jump(page)}>
          <span><strong>{titleOf(entry)}</strong><small>{printDate(entry.date, dateFormat)}</small></span>
          <span className="index-leader"/><span>{page + 1}</span>
        </button></li>)}
      </ol> : <div className="book-empty">
        <p>Your first dream will appear here.</p>
        <button className="text-button" onClick={onWrite}><Icon name="pen" size={16}/> Write a dream</button>
        <button className="text-button" onClick={() => onImages()}><Icon name="upload" size={16}/> Add images</button>
      </div>}
    </div>}
    {leaf.kind === "text" && <div className="leaf-scroll book-flow" tabIndex={visible ? 0 : undefined} aria-label={titleOf(leaf.entry)}>
      {leaf.first ? <div className="book-heading">
        <button className={`paper-bookmark ${leaf.entry.favourite ? "marked" : ""}`} aria-label="Bookmark dream" aria-pressed={leaf.entry.favourite} disabled={saving} onClick={() => onBookmark(leaf.entry)}><Icon name="bookmark"/></button>
        {leaf.entry.details?.label && <p className="leaf-continuation">{leaf.entry.details.label}</p>}
        <p className="hand">{bookDate(leaf.entry)}</p>
        <h2>{titleOf(leaf.entry)}</h2>
        <div className="book-actions">
          <button className="text-button" onClick={() => onEdit(leaf.entry)}><span className="book-action-icon"><Icon name="pen" size={16}/></span>{bookActions[0]}</button>
          <button className="text-button" onClick={() => onImages(leaf.entry)}><span className="book-action-icon"><Icon name="upload" size={16}/></span>{bookActions[1]}</button>
          <button className="text-button" onClick={() => onVoice(leaf.entry)}><span className="book-action-icon"><Icon name="mic" size={16}/></span>{bookActions[2]}</button>
        </div>
      </div> : <p className="book-running-title">{titleOf(leaf.entry)}</p>}
      {leaf.blocks.map((block, index) => {
        if (block.kind === "prose") return <JournalProse key={index} block={block}/>;
        if (block.kind === "audio") return <div className="book-audio" key={block.id}>{nearby && <AudioNote id={block.id}/>}</div>;
        return <figure className="book-inline-photo" key={block.image.id}>
          <div className="book-inline-photo-slot">{nearby && <EntryImage entryId={leaf.entry.id} image={block.image} index={block.index} eager/>}</div>
          {block.image.description && <figcaption className="hand">{block.image.description}</figcaption>}
        </figure>;
      })}
    </div>}
    {leaf.kind === "photo" && <>
      <p className="leaf-continuation">{titleOf(leaf.entry)}</p>
      <figure className="book-photo-frame">
        {nearby && <EntryImage entryId={leaf.entry.id} image={leaf.image} index={leaf.index} eager/>}
        {leaf.image.description && <figcaption className="hand">{leaf.image.description}</figcaption>}
      </figure>
      <button className="text-button book-photo-edit" onClick={() => onImages(leaf.entry)}><Icon name="pen" size={16}/> Edit images</button>
    </>}
    {leaf.kind !== "title" && leaf.kind !== "blank" && <footer className="book-page-number"><span/>{index + 1}<span/></footer>}
  </article>;
}

export function BookReader({ active, target, entries, prefs, saving, onPlain, onClose, onWrite, onEdit, onImages, onVoice, onBookmark }: Props) {
  const [measured, setMeasured] = useState<{ entries: Entry[]; book: ReturnType<typeof bookPages> }>();
  const book = useMemo(() => measured?.entries === entries ? measured.book : bookPages(entries), [entries, measured]);
  const requestedPage = target === "contents" ? 1 : book.starts.get(target ?? "") ?? 0;
  const [page, setPage] = useState(requestedPage);
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [moving, setMoving] = useState(false);
  const [activated, setActivated] = useState(false);
  const position = useRef(requestedPage);
  const previous = useRef<{ active: boolean; target?: string; book: typeof book; plain: boolean } | undefined>(undefined);
  const pending = useRef<{ index: number; count: number } | undefined>(undefined);
  const flip = useRef<{ pageFlip: () => FlipEngine | undefined }>(null);
  const reader = useRef<HTMLElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const measuringPage = useRef<HTMLDivElement>(null);
  const reduced = useSyncExternalStore(subscribeMotion, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
  const plain = reduced || prefs.flat;
  const pageCount = book.pages.length;
  const leaves = useMemo(() => Array.from({ length: pageCount }, (_, index) => <FlipLeaf key={index} index={index}/>), [pageCount]);
  const spread = !plain && orientation === "landscape";

  useEffect(() => {
    if (active && !plain) setActivated(true);
  }, [active, plain]);

  useLayoutEffect(() => {
    const surface = container.current;
    const host = measuringPage.current;
    const root = reader.current;
    if (!active || !surface || !host || !root) return;
    let frame = 0;
    let lastSize = "";
    function reflow(force = false) {
      if (!surface || !host || !root) return;
      const size = `${root.clientWidth}:${surface.clientWidth}:${surface.clientHeight}`;
      if (!force && size === lastSize) return;
      lastSize = size;
      setMeasured({ entries, book: bookPages(entries, measureBook(host, root, surface)) });
    }
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => reflow());
    });
    function fontLoaded() { reflow(true); }
    reflow();
    resize.observe(root);
    resize.observe(surface);
    document.fonts.addEventListener("loadingdone", fontLoaded);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      document.fonts.removeEventListener("loadingdone", fontLoaded);
    };
  }, [active, entries, plain, prefs.textSize]);

  function ready(engine: FlipEngine) {
    const next = pending.current;
    if (next && engine.getPageCount() === next.count) {
      pending.current = undefined;
      engine.turnToPage(next.index);
    }
    setOrientation(engine.getOrientation());
    moveTo(engine.getCurrentPageIndex());
  }

  function moveTo(index: number) {
    position.current = index;
    setPage(index);
  }

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { active, target, book, plain };
    if (!active) return;
    const navigated = !before?.active || before.target !== target;
    const layoutChanged = before?.book !== book;
    if (!navigated && !layoutChanged && before?.plain === plain) return;
    let destination = navigated ? requestedPage : Math.min(position.current, book.total - 1);
    if (!navigated && layoutChanged && before) {
      const old = before.book.pages[position.current];
      const equivalent = book.pages.findIndex(leaf => leaf.key === old?.key);
      if (equivalent >= 0) destination = equivalent;
      else if (old && "entry" in old) destination = book.starts.get(old.entry.id) ?? destination;
    }
    setMoving(false);
    if (plain) {
      pending.current = undefined;
      moveTo(destination);
    } else {
      pending.current = { index: destination, count: book.pages.length };
      const engine = flip.current?.pageFlip();
      if (engine && engine.getPageCount() === book.pages.length) {
        engine.update();
        ready(engine);
      } else moveTo(destination);
    }
    if (navigated) reader.current?.focus({ preventScroll: true });
  }, [active, book, plain, requestedPage, target]);

  // StPageFlip reserves its drag handling for page edges. The reading area keeps native scrolling and selection.
  useEffect(() => {
    const area = container.current;
    if (!area) return;
    function keepReaderGestures(event: MouseEvent | TouchEvent) {
      const element = event.target as HTMLElement | null;
      const touch = "changedTouches" in event ? event.changedTouches[0] : event;
      if (!element || !touch || !area) return;
      const { left, right, top, bottom } = area.getBoundingClientRect();
      const edge = Math.min(touch.clientX - left, right - touch.clientX) <= 64;
      const corner = edge && Math.min(touch.clientY - top, bottom - touch.clientY) <= 74;
      if (!corner || element.closest("button, a, audio")) event.stopPropagation();
    }
    area.addEventListener("mousedown", keepReaderGestures, true);
    area.addEventListener("touchstart", keepReaderGestures, true);
    return () => {
      area.removeEventListener("mousedown", keepReaderGestures, true);
      area.removeEventListener("touchstart", keepReaderGestures, true);
    };
  }, []);

  function jump(index: number) {
    if (plain) moveTo(index);
    else {
      const engine = flip.current?.pageFlip();
      if (!engine) return;
      engine.turnToPage(index);
      ready(engine);
    }
  }

  const shown = Math.min(page, book.total - 1);
  const lastShown = Math.min(shown + (spread ? 1 : 0), book.total - 1);
  const canGoBack = shown > 0;
  const canGoForward = lastShown < book.total - 1;

  function step(delta: -1 | 1) {
    if (delta < 0 ? !canGoBack : !canGoForward) return;
    if (plain) moveTo(shown + delta);
    else {
      const engine = flip.current?.pageFlip();
      if (!engine || engine.getState() === "flipping" || engine.getState() === "user_fold") return;
      if (delta > 0) engine.flipNext("bottom");
      else engine.flipPrev("bottom");
    }
  }

  return <section ref={reader} className="journal-reader" aria-label="Dream journal" tabIndex={-1} hidden={!active} onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target !== reader.current) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); step(event.key === "ArrowLeft" ? -1 : 1); }
  }}>
    <div className="reader-tools">
      <button className="text-button" onClick={onClose}><Icon name="left" size={17}/> Close journal</button>
      <div className="reader-utilities">
        <button className="text-button" onClick={() => jump(1)}><Icon name="list" size={18}/> Index</button>
        {!reduced && <button className="text-button" aria-pressed={plain} onClick={() => onPlain(!plain)}>{plain ? "Book view" : "Plain view"}</button>}
      </div>
    </div>
    <BookContext.Provider value={{ pages: book.pages, page: shown, spread, prefs, saving, jump, onWrite, onEdit, onImages, onVoice, onBookmark }}>
      <div className="book-measure book-leaf book-text" ref={measuringPage} aria-hidden="true" inert/>
      <div className="book-surface" ref={container} hidden={plain} data-orientation={orientation} data-moving={moving || undefined}>
        {activated && <HTMLFlipBook ref={flip} className="journal-flip" style={{}} startPage={requestedPage}
          width={BOOK_SIZE.width} height={BOOK_SIZE.height} minWidth={BOOK_SIZE.minWidth} maxWidth={BOOK_SIZE.width}
          minHeight={BOOK_SIZE.minHeight} maxHeight={BOOK_SIZE.height} size="stretch"
          showCover={false} autoSize={false} drawShadow maxShadowOpacity={.46} flippingTime={650} startZIndex={1}
          usePortrait useMouseEvents showPageCorners disableFlipByClick mobileScrollSupport clickEventForward swipeDistance={30} renderOnlyPageLengthChange
          onInit={event => ready(event.object as FlipEngine)}
          onUpdate={event => ready(event.object as FlipEngine)}
          onFlip={event => { moveTo(event.data); setOrientation((event.object as FlipEngine).getOrientation()); }}
          onChangeOrientation={event => setOrientation(event.data)}
          onChangeState={event => setMoving(event.data === "user_fold" || event.data === "flipping")}>
          {leaves}
        </HTMLFlipBook>}
      </div>
      {plain && <div className="book-plain"><Leaf key={shown} index={shown}/></div>}
    </BookContext.Provider>
    <div className="page-controls">
      <button className="text-button" disabled={!canGoBack || moving} onClick={() => step(-1)}><Icon name="left"/> Previous</button>
      <span aria-live="polite">{lastShown === shown ? `Page ${shown + 1}` : `Pages ${shown + 1}–${lastShown + 1}`} of {book.total}</span>
      <button className="text-button" disabled={!canGoForward || moving} onClick={() => step(1)}>Next <Icon name="right"/></button>
    </div>
    {!plain && <p className="book-gesture-hint">Drag a page corner to turn it.</p>}
  </section>;
}
