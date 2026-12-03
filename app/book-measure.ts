import { BOOK_SIZE, type BookBlock, type BookFit } from "./book-pages";
import { printDate, titleOf, type Entry } from "./model";
import { proseStyle } from "./prose";

export const bookActions = ["Edit entry", "Add images", "Add voice note"];

export function bookDate(entry: Entry) {
  const date = printDate(entry.date, { month: "long", day: "numeric", year: "numeric" });
  return entry.details?.time ? date + " · " + entry.details.time : date;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function header(entry: Entry, first: boolean) {
  if (!first) return node("p", "book-running-title", titleOf(entry));
  const heading = node("div", "book-heading");
  if (entry.details?.label) heading.append(node("p", "leaf-continuation", entry.details.label));
  heading.append(node("p", "hand", bookDate(entry)), node("h2", "", titleOf(entry)));
  const actions = node("div", "book-actions");
  for (const label of bookActions) {
    const button = node("button", "text-button");
    button.append(node("span", "book-action-icon"), document.createTextNode(label));
    actions.append(button);
  }
  heading.append(actions);
  return heading;
}

function blockNode(block: BookBlock) {
  if (block.kind === "audio") return node("div", "book-audio");
  if (block.kind === "image") {
    const photo = node("figure", "book-inline-photo");
    photo.append(node("div", "book-inline-photo-slot"));
    if (block.image.description) photo.append(node("figcaption", "hand", block.image.description));
    return photo;
  }
  const style = proseStyle(block);
  const element = node(style.tag, style.className);
  const content = style.list ? element.appendChild(node("li")) : element;
  if (element instanceof HTMLOListElement && block.ordinal) element.start = block.ordinal;
  for (const run of block.runs) {
    content.append(run.style ? node(run.style, "", run.text) : document.createTextNode(run.text));
  }
  return element;
}

export function measureBook(host: HTMLElement, reader: HTMLElement, surface: HTMLElement): BookFit {
  const narrow = matchMedia("(max-width: 729px)").matches;
  const width = surface.clientWidth || Math.min(reader.clientWidth, BOOK_SIZE.width * (narrow ? 1 : 2));
  const height = surface.clientHeight || width * BOOK_SIZE.height / (BOOK_SIZE.width * (narrow ? 1 : 2));
  const single = width < BOOK_SIZE.minWidth * 2;
  const pageWidth = Math.min(width / (single ? 1 : 2), height * BOOK_SIZE.width / BOOK_SIZE.height, BOOK_SIZE.width);
  host.style.width = pageWidth + "px";
  host.style.height = pageWidth * BOOK_SIZE.height / BOOK_SIZE.width + "px";
  const body = node("div", "leaf-scroll book-flow");
  const footer = node("footer", "book-page-number", "000");
  host.replaceChildren(body, footer);
  const css = getComputedStyle(body);
  const bodyHeight = body.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - 4;
  function measure(element: HTMLElement) {
    body.replaceChildren(element);
    return Math.ceil(element.getBoundingClientRect().height);
  }
  return {
    height: Math.max(40, bodyHeight),
    gap: parseFloat(css.rowGap) || 0,
    header: (entry, first) => measure(header(entry, first)),
    block: block => measure(blockNode(block)),
  };
}
