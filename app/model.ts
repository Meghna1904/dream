export type Entry = {
  id: string;
  date: string;
  title: string;
  body: string;
  themes: string[];
  favourite: boolean;
  fragment?: boolean;
  recorded?: string[];
};

export const themes = {
  midnight: { name: "Midnight Library", colours: ["#141923", "#252D3B", "#A9A0BC", "#C2A373", "#F1E9DA", "#302B32"] },
  velvet: { name: "Velvet Dreams", colours: ["#211720", "#372432", "#C3A7BA", "#D5A27D", "#F4E5DE", "#402934"] },
  lavender: { name: "Lavender Haze", colours: ["#222031", "#332D48", "#C9BBDC", "#DAC2A3", "#F1EAF5", "#352D41"] },
  forest: { name: "Forgotten Forest", colours: ["#17211D", "#26382D", "#AFBDAC", "#C9AE78", "#EBEBDA", "#28332C"] },
  sepia: { name: "Sepia Memories", colours: ["#261E19", "#3A2D23", "#C6AA98", "#D9AD78", "#F5E6CD", "#49322A"] },
  blue: { name: "Blue Hour", colours: ["#151E2A", "#263649", "#A7BACD", "#D2BC99", "#EBEEF0", "#2C3441"] },
};

export type Theme = keyof typeof themes;
export type Preferences = {
  theme: Theme;
  coverTitle: string;
  cover: string;
  paper: string;
  owner: string;
  volume: string;
  textSize: number;
  flat: boolean;
  engravings: boolean;
};

export const defaults: Preferences = {
  theme: "midnight", coverTitle: "Between Worlds", cover: "", paper: "", owner: "", volume: "I", textSize: 18, flat: false, engravings: true,
};

export const examples: Entry[] = [
  { id: "example-train", date: "2025-10-24", title: "The last train to somewhere", body: "The station was built into the side of a mountain, but the tracks ran straight into the sea. I waited under a clock with no hands. Someone had left a letter on the bench beside me, addressed in my own handwriting.\n\nWhen the train came it was lit from within, warm as a room I used to know. I stepped on before I could read the letter. Out the window, the mountains gave way to a sky full of water.", themes: ["Thresholds", "Water", "Longing"], favourite: false },
  { id: "example-garden", date: "2025-10-21", title: "A garden beneath the tide", body: "Below the tide there was a garden. I could breathe beside the roses and see thin fish slip between the stems. At the end of the path stood a door, its frame bright with salt. I turned the handle and heard rain on the other side.", themes: ["Water", "Thresholds", "Wonder"], favourite: false },
  { id: "example-house", date: "2025-10-18", title: "The house with borrowed rooms", body: "My childhood home had borrowed rooms from every place I had lived. The stairwell smelled of oranges. I followed the sound of the kettle through a doorway, and found myself knocking on my own front door.", themes: ["Thresholds", "Home", "Longing"], favourite: false },
];

export function localDate() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function printDate(date: string, options: Intl.DateTimeFormatOptions) {
  return date ? new Date(date + "T12:00:00").toLocaleDateString("en-GB", options) : "Undated";
}

export function titleOf(entry: Entry) {
  return entry.title || (entry.fragment ? "Untitled fragment" : "Untitled dream");
}

export function sortEntries(entries: Entry[]) {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date));
}

export function readingPages(text: string, size = 1800) {
  const pages: string[] = [];
  let start = 0;
  while (text.length - start > size) {
    const limit = start + size;
    const paragraph = text.lastIndexOf("\n\n", limit);
    const word = text.lastIndexOf(" ", limit);
    const end = paragraph > start + size / 2 ? paragraph + 2 : word > start ? word + 1 : limit;
    pages.push(text.slice(start, end));
    start = end;
  }
  pages.push(text.slice(start));
  return pages;
}

export function paperInk(paper: string, ink: string) {
  function luminance(hex: string) {
    const linear = [1, 3, 5].map(index => {
      const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  }
  const ground = luminance(paper);
  const text = luminance(ink);
  if ((Math.max(ground, text) + .05) / (Math.min(ground, text) + .05) >= 4.5) return ink;
  return ground > .179 ? "#000000" : "#ffffff";
}

function openAudio() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("between-worlds-audio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("notes");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function keepAudio(id: string, audio: Blob) {
  const db = await openAudio();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("notes", "readwrite");
      transaction.objectStore("notes").put(audio, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function loadAudio(id: string) {
  const db = await openAudio();
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction("notes").objectStore("notes").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
