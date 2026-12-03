"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { defaults, localDate, paperInk, printDate, readingPages, sortEntries, themes, titleOf, type Entry, type Preferences, type Theme } from "./model";
import { Engraving, Icon, Spark, type IconName } from "./ornaments";
import { Archive, Connections } from "./views";
import { AudioNote, Recorder } from "./recorder";
import { IndexRow, ScreenTitle } from "./primitives";
import { IMAGE_LIMIT, type JournalImage } from "./entry-data";
import { addDraftImages, EntryImage, ImageEditor, removeDraftImage } from "./journal-images";
import { getStored, useJournalStorage, writeStored } from "./journal-storage";

const navigation: { name: string; icon: IconName }[] = [
  { name: "Journal", icon: "book" }, { name: "Archive", icon: "archive" }, { name: "Record", icon: "mic" },
  { name: "Patterns", icon: "stars" }, { name: "Settings", icon: "settings" },
];
const monthDate = { month: "long", day: "numeric", year: "numeric" } as const;

function blankEntry(fragment = false): Entry {
  return { id: crypto.randomUUID(), date: localDate(), title: "", body: "", themes: [], favourite: false, fragment };
}

export default function Journal() {
  const [section, setSection] = useState("Journal");
  const { mode, entries, reload, saveEntry, bookmark } = useJournalStorage();
  const [prefs, setPrefs] = useState(defaults);
  const [draft, setDraft] = useState<Entry>();
  const [resume, setResume] = useState<Entry>();
  const [page, setPage] = useState<string>();
  const [part, setPart] = useState(0);
  const [showContents, setShowContents] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [started, setStarted] = useState("");
  const [saving, setSaving] = useState(false);
  const [preparingImages, setPreparingImages] = useState(false);
  const [imageError, setImageError] = useState("");
  const activeDraft = useRef<Entry | undefined>(undefined);
  const working = useRef(false);
  const importingImages = useRef(false);
  const [captureTarget, setCaptureTarget] = useState<Entry>();
  const [dim, setDim] = useState(false);
  const touch = useRef<{ x: number; y: number } | undefined>(undefined);
  const main = useRef<HTMLElement>(null);
  const focusNext = useRef(false);

  useEffect(() => {
    setPrefs({ ...defaults, ...getStored<Partial<Preferences>>("preferences", {}) });
    setResume(getStored<Entry | undefined>("draft", undefined));
    const date = getStored("started", localDate());
    setStarted(date);
    try { writeStored("started", date); } catch { setStorageError("Device storage is unavailable."); }
    function onHash() {
      const name = navigation.find(item => "#" + item.name.toLowerCase() === location.hash)?.name;
      setSection(name ?? "Journal");
      setPage(undefined);
      setPart(0);
      activeDraft.current = undefined;
      setDraft(undefined);
      setShowContents(false);
    }
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    function cacheShell() {
      void navigator.serviceWorker.ready.then(({ active }) => {
        const assets = performance.getEntriesByType("resource").map(entry => entry.name);
        active?.postMessage({ assets });
      });
    }
    void navigator.serviceWorker.register("/sw.js").then(cacheShell).catch(() => {});
    window.addEventListener("load", cacheShell);
    document.fonts.ready.then(cacheShell);
    return () => window.removeEventListener("load", cacheShell);
  }, []);

  useEffect(() => {
    if (!focusNext.current) return;
    main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    focusNext.current = false;
  }, [section, page, part, draft?.id]);

  function returnToTop() {
    focusNext.current = true;
    window.scrollTo(0, 0);
  }

  function navigate(name: string, hash?: string) {
    returnToTop();
    setSection(name);
    setPage(undefined);
    setPart(0);
    activeDraft.current = undefined;
    setDraft(undefined);
    setShowContents(false);
    const destination = hash ?? "#" + name.toLowerCase();
    if (location.hash !== destination) history.pushState(null, "", destination);
  }

  function openEntry(id: string, part = 0) {
    navigate("Journal");
    setPage(id);
    setPart(part);
  }

  function savePreferences(next: Preferences) {
    setPrefs(next);
    try { writeStored("preferences", next); setStorageError(""); }
    catch { setStorageError("Your settings could not be saved on this device."); }
  }

  function changeDraft(next: Entry) {
    activeDraft.current = next;
    setDraft(next);
    setResume(next);
    try { writeStored("draft", next); setStorageError(""); }
    catch { setStorageError("Your draft could not be saved on this device."); }
  }

  function startWriting(entry = blankEntry()) {
    navigate("Record");
    setImageError("");
    activeDraft.current = entry;
    setDraft(entry);
  }

  async function saveDraft(event: FormEvent) {
    event.preventDefault();
    if (!draft || working.current || importingImages.current || (!draft.body.trim() && !draft.recorded?.length && !draft.images?.length)) return;
    const clean = { ...draft, title: draft.title.trim(), body: draft.body.trim() };
    working.current = true;
    setSaving(true);
    setStorageError("");
    try {
      await saveEntry(clean);
      if (getStored<Entry | undefined>("draft", undefined)?.id === clean.id) {
        try { localStorage.removeItem("between-worlds-draft"); } catch { /* entry is already saved */ }
      }
      setResume(previous => previous?.id === clean.id ? undefined : previous);
      if (activeDraft.current?.id === clean.id) openEntry(clean.id);
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "The entry could not be saved.");
    } finally {
      working.current = false;
      setSaving(false);
    }
  }

  async function selectImages(files: File[]) {
    const selected = activeDraft.current;
    if (!selected || importingImages.current || working.current) return;
    importingImages.current = true;
    setPreparingImages(true);
    setImageError("");
    try {
      const available = IMAGE_LIMIT - (selected.images?.length ?? 0);
      const { images, errors } = await addDraftImages(files.slice(0, available));
      const currentDraft = activeDraft.current;
      if (currentDraft?.id !== selected.id) {
        for (const image of images) void removeDraftImage(image.id).catch(() => {});
        return;
      }
      if (images.length) changeDraft({ ...currentDraft, images: [...(currentDraft.images ?? []), ...images] });
      if (files.length > available) errors.push(`An entry can hold up to ${IMAGE_LIMIT} images.`);
      setImageError(errors.join(" "));
    } finally {
      importingImages.current = false;
      setPreparingImages(false);
    }
  }

  function changeImages(images: JournalImage[]) {
    const draft = activeDraft.current;
    if (!draft) return;
    const original = entries.find(entry => entry.id === draft.id);
    for (const image of draft.images ?? []) {
      if (!image.remote && !images.some(item => item.id === image.id) && !original?.images?.some(item => item.id === image.id)) {
        void removeDraftImage(image.id).catch(() => {});
      }
    }
    changeDraft({ ...draft, images });
  }

  async function toggleBookmark(entry: Entry) {
    if (working.current) return;
    working.current = true;
    setSaving(true);
    setStorageError("");
    try { await bookmark(entry); }
    catch (error) { setStorageError(error instanceof Error ? error.message : "The bookmark could not be saved."); }
    finally { working.current = false; setSaving(false); }
  }

  const visible = sortEntries(entries);
  const leaves = section === "Journal" && page ? visible.flatMap(entry => readingPages(entry.body).map((text, part) => ({ entry, text, part }))) : [];
  const currentIndex = leaves.findIndex(leaf => leaf.entry.id === page && leaf.part === part);
  const currentLeaf = leaves[currentIndex];
  const current = currentLeaf?.entry;
  const mostRecent = visible.slice(0, 3);
  const colour = themes[prefs.theme].colours;
  const styles = {
    "--background": colour[0], "--surface": colour[1], "--palette-muted": colour[2], "--palette-gold": colour[3],
    "--paper": prefs.paper || colour[4], "--ink": prefs.paper ? paperInk(prefs.paper, colour[5]) : colour[5], "--cover": prefs.cover || colour[1],
    "--reading-size": prefs.textSize + "px",
  } as CSSProperties;

  function turn(delta: number) {
    const next = leaves[currentIndex + delta];
    if (next) openEntry(next.entry.id, next.part);
  }

  return <div className={"app" + (dim && section === "Record" ? " dim" : "")} style={styles}>
    <a className="skip" href="#main" onClick={event => { event.preventDefault(); main.current?.focus(); }}>Skip to content</a>
    <header className="masthead">
      <div className="masthead-inner">
        <a className="wordmark" href="#journal" onClick={event => { event.preventDefault(); navigate("Journal"); }}>
          <span className="seal"><Icon name="moon" size={23}/></span><span>Between Worlds</span>
        </a>
        <nav aria-label="Main navigation">
          {navigation.map(item => <a href={"#" + item.name.toLowerCase()} key={item.name} aria-current={section === item.name ? "page" : undefined} className={item.name === "Record" ? "nav-record" : ""} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); if (item.name === "Record") setCaptureTarget(undefined); navigate(item.name); }}>
            <Icon name={item.icon} size={17}/><span>{item.name}</span>
          </a>)}
        </nav>
      </div>
    </header>
    <main ref={main} id="main" tabIndex={-1} className={section === "Journal" && !current ? "main home" : "main"}>
      {storageError && <p className="notice" role="alert">{storageError}</p>}
      {mode === "unavailable" && <div className="notice" role="status">The online journal is unavailable. <button className="text-button accent" onClick={() => { setStorageError(""); void reload(); }}>Retry connection</button></div>}
      {section === "Journal" && !current && <>
        <section className="hero" aria-labelledby="home-title">
          <div className="hero-copy">
            <div className="chapter-mark" aria-hidden="true"><Spark size={19}/><span/></div>
            <h1 id="home-title" tabIndex={-1}>Your dream<br/>{" "}journal.</h1>
            <p>A quiet place for the worlds you visit in sleep.</p>
            <div className="hero-actions">
              <button className="button primary" onClick={() => visible.length ? openEntry(visible[0].id) : startWriting()}><Icon name="book"/> Open journal</button>
              <button className="button quiet" onClick={() => { setCaptureTarget(undefined); navigate("Record"); }}><Icon name="mic"/> Record a dream</button>
            </div>
          </div>
          <figure className="book-figure">
            <button className="closed-book" aria-label="Open your dream journal" onClick={() => visible.length ? openEntry(visible[0].id) : startWriting()}>
              <span className="back-cover"/><span className="page-block"/><span className="ribbon"/>
              <span className="book-cover">
                <span className="cover-spine"/><span className="cover-border"/>
                <span className="cover-corner top-left"/><span className="cover-corner top-right"/><span className="cover-corner bottom-left"/><span className="cover-corner bottom-right"/>
                <span className="cover-content">
                  {prefs.engravings ? <Engraving/> : <span className="engraving"/>}
                  <span className="cover-title">{prefs.coverTitle === defaults.coverTitle ? <>Between<br/>Worlds</> : prefs.coverTitle || defaults.coverTitle}</span>
                  <span className="cover-rule"><Spark size={11}/></span>
                  <span className="cover-volume">Volume {prefs.volume || "I"}</span>
                  {prefs.owner && <span className="cover-owner">{prefs.owner}</span>}
                  {started && <span className="cover-start">Since {printDate(started, { month: "long", year: "numeric" })}</span>}
                </span>
              </span>
            </button>
            <figcaption><span/> <button className="text-button" onClick={() => visible.length ? openEntry(visible[0].id) : startWriting()}>Tap the cover to open</button> <span/></figcaption>
          </figure>
        </section>
        <div className="dividing-rule" aria-hidden="true"><Spark size={13}/></div>
        <section className="recent" aria-labelledby="recent-title">
          <div className="section-heading"><h2 id="recent-title">Recent entries</h2><button className="text-button accent" onClick={() => navigate("Archive")}>View archive <Icon name="arrow" size={17}/></button></div>
          {mostRecent.length ? mostRecent.map(entry => <IndexRow key={entry.id} entry={entry} onOpen={() => openEntry(entry.id)}/>) : <p className="empty">{mode === "loading" ? "Opening your journal…" : "Your first dream will appear here."}</p>}
        </section>
      </>}
      {section === "Journal" && current && <>
        <div className="reader-tools">
          <button className="text-button" onClick={() => navigate("Journal")}><Icon name="left"/> Close journal</button>
          <button className="text-button" aria-expanded={showContents} onClick={() => setShowContents(!showContents)}><Icon name="list"/> Contents</button>
        </div>
        {showContents && <div className="contents">{visible.map(entry => <IndexRow key={entry.id} entry={entry} onOpen={() => openEntry(entry.id)}/>)}</div>}
        <div className={`book-open ${prefs.flat ? "flat" : ""}`} onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }} onTouchEnd={event => {
          if (!touch.current || prefs.flat) return;
          const dx = event.changedTouches[0].clientX - touch.current.x;
          const dy = event.changedTouches[0].clientY - touch.current.y;
          touch.current = undefined;
          if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 2 && !window.getSelection()?.toString()) turn(dx < 0 ? 1 : -1);
        }}>
          {!prefs.flat && <aside className="paper leaf-left">
            <div className="verso"><Spark size={23}/><span className="hand">{printDate(current.date, monthDate)}</span>{prefs.engravings && <Engraving/>}<span>Volume {prefs.volume || "I"}</span></div>
          </aside>}
          <article key={current.id + ":" + part} className="paper leaf-right">
            <button className={`paper-bookmark ${current.favourite ? "marked" : ""}`} aria-label="Bookmark dream" aria-pressed={current.favourite} disabled={saving} onClick={() => void toggleBookmark(current)}><Icon name="bookmark"/></button>
            <p className="hand">{printDate(current.date, monthDate)}</p>
            <h1 tabIndex={-1}>{titleOf(current)}</h1>
            <div className="entry-prose">{currentLeaf.text.trim()}</div>
            {part === 0 && !!current.images?.length && <div className="entry-images">{current.images.map((image, index) => <figure key={image.id}><EntryImage entryId={current.id} image={image} index={index}/></figure>)}</div>}
            {part === 0 && !!current.recorded?.length && <div className="audio-notes">{current.recorded.map(id => <AudioNote key={id} id={id}/>)}</div>}
            {part === 0 && !!current.themes.length && <p className="entry-motifs">{current.themes.join(" / ")}</p>}
            <div className="entry-actions"><button className="text-button" onClick={() => startWriting(current)}><Icon name="pen" size={16}/> Edit entry</button><button className="text-button" onClick={() => { setCaptureTarget(current); navigate("Record"); }}><Icon name="mic" size={16}/> Add voice note</button></div>
          </article>
        </div>
        <div className="page-controls"><button className="text-button" disabled={currentIndex <= 0} onClick={() => turn(-1)}><Icon name="left"/> Previous</button><span aria-live="polite">Page {currentIndex + 1} of {leaves.length}</span><button className="text-button" disabled={currentIndex >= leaves.length - 1} onClick={() => turn(1)}>Next <Icon name="right"/></button></div>
      </>}
      {section === "Archive" && <Archive entries={visible} loading={mode === "loading"} onOpen={openEntry} onWrite={() => startWriting()}/>}
      <div hidden={section !== "Record" || !!draft}>
        <Recorder dim={dim} setDim={setDim} onWrite={fragment => startWriting(blankEntry(fragment))} draftAvailable={!!resume} onResume={() => resume && startWriting(resume)} onRecorded={audioId => {
          const target = captureTarget ?? blankEntry();
          const next = { ...target, recorded: [...(target.recorded ?? []), audioId] };
          setCaptureTarget(next);
          setResume(next);
          try { writeStored("draft", next); } catch { setStorageError("Your voice note was kept, but the browser could not save the draft."); }
        }} onKeep={() => captureTarget && startWriting(captureTarget)}/>
      </div>
      {section === "Record" && draft && <section className="editor-shell">
        <button className="text-button" onClick={() => navigate("Record")}><Icon name="left"/> Back to capture</button>
        <form className="paper editor" onSubmit={saveDraft}>
          <h1 tabIndex={-1}>{draft.fragment ? "A dream fragment" : "Write your dream"}</h1>
          <label>Title <span>(optional)</span><input maxLength={200} disabled={saving} value={draft.title} onChange={event => changeDraft({ ...(activeDraft.current ?? draft), title: event.target.value })} placeholder="Untitled dream"/></label>
          <label>Date <span>(optional)</span><input type="date" disabled={saving} value={draft.date} onChange={event => changeDraft({ ...(activeDraft.current ?? draft), date: event.target.value })}/></label>
          <label>Dream<textarea rows={10} disabled={saving} value={draft.body} onChange={event => changeDraft({ ...(activeDraft.current ?? draft), body: event.target.value })} placeholder="What do you remember?" required={!draft.recorded?.length && !draft.images?.length}/></label>
          {!!draft.recorded?.length && <div className="audio-notes">{draft.recorded.map(id => <AudioNote key={id} id={id}/>)}</div>}
          <ImageEditor entryId={draft.id} images={draft.images ?? []} busy={saving || preparingImages} onSelect={files => void selectImages(files)} onChange={changeImages}/>
          {imageError && <p className="image-error" role="alert">{imageError}</p>}
          <label>Themes <span>(comma-separated)</span><input disabled={saving} defaultValue={draft.themes.join(", ")} onChange={event => changeDraft({ ...(activeDraft.current ?? draft), themes: event.target.value.split(",").map(theme => theme.trim()).filter(Boolean) })} placeholder="Water, thresholds, home"/></label>
          <button className="button primary" type="submit" disabled={saving || preparingImages || mode === "loading" || mode === "unavailable"}>{saving ? "Saving entry…" : "Save entry"} <Icon name="arrow" size={18}/></button>
        </form>
      </section>}
      {section === "Patterns" && <Connections entries={visible} loading={mode === "loading"} onOpen={openEntry}/>}
      {section === "Settings" && <Settings prefs={prefs} onChange={savePreferences} mode={mode}/>}
    </main>
    <footer className="footer"><Icon name="moon" size={16}/> <span>Between Worlds</span></footer>
  </div>;
}

function Settings({ prefs, onChange, mode }: { prefs: Preferences; onChange: (prefs: Preferences) => void; mode: ReturnType<typeof useJournalStorage>["mode"] }) {
  const selected = themes[prefs.theme];
  return <section className="secondary settings">
    <ScreenTitle title="Make it yours">Choose how your journal looks and reads.</ScreenTitle>
    <h2>Palette</h2>
    <fieldset className="theme-grid"><legend className="sr-only">Journal palette</legend>{Object.entries(themes).map(([key, value]) => <label className="theme-option" key={key}>
      <input type="radio" name="theme" checked={key === prefs.theme} onChange={() => onChange({ ...prefs, theme: key as Theme, cover: "", paper: "" })}/>
      <span className="swatches" aria-hidden="true">{value.colours.slice(0, 5).map(colour => <i key={colour} style={{ backgroundColor: colour }}/>)}</span><span>{value.name}</span>{prefs.theme === key && <Icon name="check" size={16}/>}
    </label>)}</fieldset>
    <h2>Cover and paper</h2>
    <div className="settings-fields">
      <label>Cover title<input maxLength={42} value={prefs.coverTitle} onChange={e => onChange({ ...prefs, coverTitle: e.target.value })}/></label>
      <label>Owner name<input maxLength={36} value={prefs.owner} onChange={e => onChange({ ...prefs, owner: e.target.value })}/></label>
      <label>Volume<input maxLength={14} value={prefs.volume} onChange={e => onChange({ ...prefs, volume: e.target.value })}/></label>
      <label>Reading size ({prefs.textSize} px)<input type="range" min="16" max="26" value={prefs.textSize} onChange={e => onChange({ ...prefs, textSize: Number(e.target.value) })}/></label>
      <label>Cover colour<input type="color" value={prefs.cover || selected.colours[1]} onChange={e => onChange({ ...prefs, cover: e.target.value })}/></label>
      <label>Paper colour<input type="color" value={prefs.paper || selected.colours[4]} onChange={e => onChange({ ...prefs, paper: e.target.value })}/></label>
    </div>
    <button className="text-button accent" disabled={!prefs.cover && !prefs.paper} onClick={() => onChange({ ...prefs, cover: "", paper: "" })}>Reset palette colours</button>
    <div className="checks">
      <label><input type="checkbox" checked={prefs.flat} onChange={e => onChange({ ...prefs, flat: e.target.checked })}/> Use plain reading layout</label>
      <label><input type="checkbox" checked={prefs.engravings} onChange={e => onChange({ ...prefs, engravings: e.target.checked })}/> Show celestial engravings</label>
    </div>
    <p className="privacy-note">{mode === "neon" ? "Saved dreams and images are stored online and linked to this browser. Keep your journal cookie to access them. Voice notes and drafts stay on this device." : mode === "local" ? "Dreams, images, and recordings are stored in this browser on this device." : "Drafts and voice notes stay on this device."}</p>
  </section>;
}
