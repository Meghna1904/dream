import { observations, type Observation } from "./dream-details";
import type { JournalImage } from "./entry-data";
import { readingPages, type Entry } from "./model";

export type BookPage =
  | { kind: "title" | "blank"; key: string }
  | { kind: "index"; key: string; items: { entry: Entry; page: number }[]; continued: boolean }
  | { kind: "text"; key: string; entry: Entry; text: string; heading?: string; first: boolean }
  | { kind: "photo"; key: string; entry: Entry; image: JournalImage; index: number };

const INDEX_LENGTH = 6;
const PAGE_LENGTH = 1300;

export function bookPages(entries: Entry[]) {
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
    function append(section: string, body: string, heading?: string, first = false) {
      readingPages(body.trim(), PAGE_LENGTH).forEach((text, part) => {
        contents.push({
          kind: "text", key: entry.id + ":" + section + ":" + part, entry, text,
          heading: part === 0 ? heading : undefined, first: first && part === 0,
        });
      });
    }
    const details = entry.details;
    append("dream", entry.body, entry.body.trim() && details && Object.keys(details).length ? "The dream" : undefined, true);
    for (const scene of details?.scenes ?? []) {
      if (scene.heading.trim() || scene.body.trim()) append(scene.id, scene.body, scene.heading || "Dream scene");
    }
    const notes = (Object.entries(observations) as [Observation, string][]).flatMap(([key, label]) => {
      const text = details?.observations?.[key]?.trim();
      return text ? [`**${label}:** ${text}`] : [];
    });
    if (notes.length) append("observations", notes.join("\n\n"), "Dream observations");
    if (details?.analysis?.trim()) append("analysis", details.analysis, "Analysis");
    if (details?.reflection?.trim()) append("reflection", details.reflection, "Reflection");
    for (const [imageIndex, image] of (entry.images ?? []).entries()) {
      contents.push({ kind: "photo", key: entry.id + ":" + image.id, entry, image, index: imageIndex });
    }
  }
  for (let page = 0; page < indexCount; page++) {
    pages.push({ kind: "index", key: "contents:" + page, items: index.slice(page * INDEX_LENGTH, (page + 1) * INDEX_LENGTH), continued: page > 0 });
  }
  pages.push(...contents);
  const total = pages.length;
  if (total % 2) pages.push({ kind: "blank", key: "blank" });
  return { pages, total, starts };
}
