export type TextRun = { text: string; style?: "strong" | "em" };
export type ProseBlock = {
  kind: "prose";
  style: "paragraph" | "heading" | "subheading" | "section" | "bullet" | "ordered" | "rule";
  runs: TextRun[];
  ordinal?: number;
  continued?: boolean;
};

export function proseStyle(block: ProseBlock): { tag: "h3" | "h4" | "hr" | "ol" | "ul" | "p"; className: string; list?: boolean } {
  if (block.style === "section" || block.style === "heading") return { tag: "h3", className: "book-prose-heading" };
  if (block.style === "subheading") return { tag: "h4", className: "book-prose-subheading" };
  if (block.style === "rule") return { tag: "hr", className: "book-prose-rule" };
  if (block.style === "ordered" && !block.continued) return { tag: "ol", className: "entry-prose book-prose-list", list: true };
  if (block.style === "bullet" && !block.continued) return { tag: "ul", className: "entry-prose book-prose-list", list: true };
  return { tag: "p", className: block.continued && (block.style === "bullet" || block.style === "ordered") ? "entry-prose book-prose-list" : "entry-prose" };
}

function inline(text: string): TextRun[] {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).filter(Boolean).map(part => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return { text: part.slice(2, -2), style: "strong" };
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return { text: part.slice(1, -1), style: "em" };
    return { text: part };
  });
}

export function proseBlocks(text: string): ProseBlock[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    const ordered = /^(\d+)\.\s+(.+)$/.exec(line);
    if (heading) return { kind: "prose", style: heading[1].length <= 2 ? "heading" : "subheading", runs: inline(heading[2]) };
    if (/^---+$/.test(line)) return { kind: "prose", style: "rule", runs: [] };
    if (ordered) return { kind: "prose", style: "ordered", ordinal: Number(ordered[1]), runs: inline(ordered[2]) };
    if (/^[-*]\s+/.test(line)) return { kind: "prose", style: "bullet", runs: inline(line.replace(/^[-*]\s+/, "")) };
    return { kind: "prose", style: "paragraph", runs: inline(line) };
  });
}

export function sliceRuns(runs: TextRun[], start: number, end = Infinity) {
  const result: TextRun[] = [];
  let cursor = 0;
  for (const run of runs) {
    const next = cursor + run.text.length;
    if (next > start && cursor < end) {
      result.push({ ...run, text: run.text.slice(Math.max(0, start - cursor), end - cursor) });
    }
    if (next >= end) break;
    cursor = next;
  }
  return result;
}
