import { observations, type Observation } from "./dream-details";
import type { JournalImage } from "./entry-data";
import { type Entry } from "./model";
import { proseBlocks, sliceRuns, type ProseBlock } from "./prose";

export type Photo = { kind: "image"; image: JournalImage; index: number };
export type BookBlock = ProseBlock | Photo | { kind: "audio"; id: string };
export type BookPage =
  | { kind: "title" | "blank"; key: string }
  | { kind: "index"; key: string; items: { entry: Entry; page: number }[]; continued: boolean }
  | { kind: "text"; key: string; entry: Entry; blocks: BookBlock[]; first: boolean }
  | { kind: "photo"; key: string; entry: Entry; image: JournalImage; index: number };

export type BookFit = {
  height: number;
  gap: number;
  header: (entry: Entry, first: boolean) => number;
  block: (block: BookBlock) => number;
};

const INDEX_LENGTH = 6;
export const BOOK_SIZE = { width: 520, height: 660, minWidth: 344, minHeight: 320 };

const fallbackFit: BookFit = {
  height: 350, gap: 10,
  header: (_entry, first) => first ? 145 : 24,
  block: block => block.kind === "image" ? 190 : block.kind === "audio" ? 48 :
    block.style === "rule" ? 1 : Math.ceil(Math.max(1, block.runs.reduce((sum, run) => sum + run.text.length, 0)) / 40) * 33,
};

function entryBlocks(entry: Entry) {
  const details = entry.details;
  const blocks: BookBlock[] = [];
  function append(text: string, heading?: string) {
    if (heading) blocks.push({ kind: "prose", style: "section", runs: [{ text: heading }] });
    blocks.push(...proseBlocks(text));
  }
  append(entry.body, entry.body.trim() && !!details && Object.keys(details).length ? "The dream" : undefined);
  for (const scene of details?.scenes ?? []) {
    if (scene.heading.trim() || scene.body.trim()) append(scene.body, scene.heading || "Dream scene");
  }
  const notes = (Object.entries(observations) as [Observation, string][]).flatMap(([key, label]) => {
    const text = details?.observations?.[key]?.trim();
    return text ? [`**${label}:** ${text}`] : [];
  });
  if (notes.length) append(notes.join("\n"), "Dream observations");
  if (details?.analysis?.trim()) append(details.analysis, "Analysis");
  if (details?.reflection?.trim()) append(details.reflection, "Reflection");
  if (entry.themes.length) append(entry.themes.join(" / "), "Themes");
  for (const id of entry.recorded ?? []) blocks.push({ kind: "audio", id });
  (entry.images ?? []).forEach((image, index) => blocks.push({ kind: "image", image, index }));
  return blocks;
}

function splitAtHeight(block: ProseBlock, height: number, measure: BookFit["block"]) {
  if (height <= 0) return;
  const text = block.runs.map(run => run.text).join("");
  let end = 0;
  let upper = text.length - 1;
  while (end < upper) {
    const mid = Math.ceil((end + upper) / 2);
    if (measure({ ...block, runs: sliceRuns(block.runs, 0, mid) }) <= height) end = mid;
    else upper = mid - 1;
  }
  if (!end) return;
  const whitespace = text.slice(0, end).search(/\s+\S*$/u);
  if (whitespace > end * .65) end = whitespace + 1;
  // Keep surrogate pairs together when an unbroken string needs a hard wrap.
  const previous = text.charCodeAt(end - 1);
  const next = text.charCodeAt(end);
  if (previous >= 0xd800 && previous <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) end--;
  if (!end) return;
  return {
    head: { ...block, runs: sliceRuns(block.runs, 0, end) },
    tail: { ...block, runs: sliceRuns(block.runs, end), continued: true },
  };
}

function paginate(entry: Entry, fit: BookFit) {
  const pages: BookPage[] = [];
  const firstHeader = fit.header(entry, true);
  const runningHeader = fit.header(entry, false);
  let first = true;
  let used = firstHeader;
  let placed: BookBlock[] = [];
  function flush() {
    if (!first && !placed.length) return;
    pages.push({ kind: "text", key: `${entry.id}:text:${pages.length}`, entry, blocks: placed, first });
    first = false;
    used = runningHeader;
    placed = [];
  }
  function add(block: BookBlock, height: number) {
    placed.push(block);
    used += height + fit.gap;
  }

  const blocks = entryBlocks(entry);
  blocks.forEach((original, index) => {
    let block = original;
    if (block.kind === "image") {
      const height = fit.block(block);
      if ((first || placed.length > 0) && used + fit.gap + height <= fit.height) add(block, height);
      else {
        flush();
        pages.push({ kind: "photo", key: `${entry.id}:photo:${block.image.id}`, entry, image: block.image, index: block.index });
      }
      return;
    }
    if (block.kind === "prose" && ["heading", "subheading", "section"].includes(block.style) && placed.length && blocks[index + 1]?.kind === "prose") {
      const next = blocks[index + 1];
      const minNext = Math.min(54, fit.block(next));
      if (used + fit.block(block) + minNext + 2 * fit.gap > fit.height) flush();
    }
    while (true) {
      const height = fit.block(block);
      const available = fit.height - used - fit.gap;
      if (height <= available) {
        add(block, height);
        break;
      }
      const fullPage = fit.height - runningHeader - fit.gap;
      const keepTogether = block.kind === "audio" || block.kind === "prose" && ["heading", "subheading", "section"].includes(block.style);
      if ((first || placed.length > 0) && (available < 54 || keepTogether && height <= fullPage)) {
        flush();
        continue;
      }
      const split: ReturnType<typeof splitAtHeight> = block.kind === "prose" ? splitAtHeight(block, available, fit.block) : undefined;
      if (split) {
        add(split.head, fit.block(split.head));
        flush();
        block = split.tail;
        continue;
      }
      // Oversized single blocks remain readable at extreme zoom or very narrow widths.
      if ((first || placed.length > 0) && available < fullPage) {
        flush();
        continue;
      }
      add(block, height);
      break;
    }
  });
  flush();
  return pages;
}

export function bookPages(entries: Entry[], fit: BookFit = fallbackFit) {
  const ordered = [...entries].sort((a, b) => {
    if (!a.date || !b.date) return Number(!a.date) - Number(!b.date);
    return a.date.localeCompare(b.date);
  });
  const indexCount = Math.max(1, Math.ceil(ordered.length / INDEX_LENGTH));
  const pages: BookPage[] = [{ kind: "title", key: "title" }];
  const index: Extract<BookPage, { kind: "index" }>["items"] = [];
  const contents: BookPage[] = [];
  const starts = new Map<string, number>();
  for (const entry of ordered) {
    const firstPage = 1 + indexCount + contents.length;
    starts.set(entry.id, firstPage);
    index.push({ entry, page: firstPage });
    contents.push(...paginate(entry, fit));
  }
  for (let page = 0; page < indexCount; page++) {
    pages.push({ kind: "index", key: "contents:" + page, items: index.slice(page * INDEX_LENGTH, (page + 1) * INDEX_LENGTH), continued: page > 0 });
  }
  pages.push(...contents);
  const total = pages.length;
  if (total % 2) pages.push({ kind: "blank", key: "blank" });
  return { pages, total, starts };
}
