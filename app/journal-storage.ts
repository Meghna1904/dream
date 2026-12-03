"use client";

import { useCallback, useEffect, useState } from "react";
import { loadDraftImage, removeDraftImage } from "./journal-images";
import type { Entry } from "./model";

export function getStored<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem("between-worlds-" + key) ?? "null") ?? fallback; }
  catch { return fallback; }
}

export function writeStored(key: string, value: unknown) {
  localStorage.setItem("between-worlds-" + key, JSON.stringify(value));
}

function updateEntries(entries: Entry[], entry: Entry) {
  return [entry, ...entries.filter(item => item.id !== entry.id)];
}

async function responseJson(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "The journal could not connect. Try again.");
  return data;
}

export function useJournalStorage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [mode, setMode] = useState<"loading" | "local" | "neon" | "unavailable">("loading");

  const reload = useCallback(async (signal?: AbortSignal) => {
    setMode("loading");
    setEntries(previous => {
      const cloud = previous.filter(entry => entry.revision);
      const cloudIds = new Set(cloud.map(entry => entry.id));
      return [...cloud, ...getStored<Entry[]>("entries", []).filter(entry => !cloudIds.has(entry.id))];
    });
    try {
      const remote: Entry[] = [];
      let cursor = "";
      do {
        const response = await fetch("/api/journal" + (cursor ? "?after=" + encodeURIComponent(cursor) : ""), { cache: "no-store", signal });
        const data = await responseJson(response);
        if (signal?.aborted) return;
        if (data.mode === "local") {
          try { writeStored("storage-mode", "local"); } catch { /* mode is still available for this session */ }
          setEntries(getStored<Entry[]>("entries", []));
          setMode("local");
          return;
        }
        remote.push(...data.entries);
        cursor = data.next ?? "";
      } while (cursor);

      const saved = new Set(remote.map(entry => entry.id));
      try { writeStored("storage-mode", "neon"); } catch { /* mode is still available for this session */ }
      setEntries([...remote, ...getStored<Entry[]>("entries", []).filter(entry => !saved.has(entry.id))]);
      setMode("neon");
    } catch {
      if (!signal?.aborted) setMode(getStored<string>("storage-mode", "") === "local" ? "local" : "unavailable");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    function reconnect() { void reload(controller.signal); }
    void reload(controller.signal);
    window.addEventListener("online", reconnect);
    return () => { controller.abort(); window.removeEventListener("online", reconnect); };
  }, [reload]);

  function saveLocal(entry: Entry) {
    const next = updateEntries(getStored<Entry[]>("entries", []), entry);
    try { writeStored("entries", next); }
    catch { throw new Error("Your browser could not save this change. Check device storage and try again."); }
    setEntries(previous => updateEntries(previous, entry));
    return entry;
  }

  async function saveEntry(entry: Entry) {
    const old = entries.find(item => item.id === entry.id);
    if (mode === "local") {
      const saved = saveLocal(entry);
      for (const image of old?.images ?? []) {
        if (!entry.images?.some(item => item.id === image.id)) void removeDraftImage(image.id).catch(() => {});
      }
      return saved;
    }
    if (mode !== "neon") throw new Error("Reconnect to the online journal to save. Your draft is still on this device.");

    const form = new FormData();
    form.append("entry", JSON.stringify(entry));
    for (const image of entry.images ?? []) {
      if (image.remote) continue;
      const blob = await loadDraftImage(image.id);
      if (!blob) throw new Error("An image is missing from this device. Remove it or add it again before saving.");
      form.append(image.id, blob, image.id);
    }
    const response = await fetch("/api/journal", { method: "PUT", body: form });
    const { entry: saved } = await responseJson(response) as { entry: Entry };
    setEntries(previous => updateEntries(previous, saved));
    try {
      const local = getStored<Entry[]>("entries", []);
      if (local.some(item => item.id === entry.id)) writeStored("entries", local.filter(item => item.id !== entry.id));
    } catch { /* the online copy has already been saved */ }
    for (const image of new Set([...(old?.images ?? []), ...(entry.images ?? [])].filter(image => !image.remote).map(image => image.id))) {
      void removeDraftImage(image).catch(() => {});
    }
    return saved;
  }

  async function bookmark(entry: Entry) {
    const favourite = !entry.favourite;
    if (!entry.revision) return saveLocal({ ...entry, favourite });
    if (mode !== "neon") throw new Error("Reconnect to the online journal to save this bookmark.");
    const response = await fetch("/api/journal", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: entry.id, revision: entry.revision, favourite }),
    });
    const { entry: saved } = await responseJson(response) as { entry: Entry };
    setEntries(previous => updateEntries(previous, saved));
    return saved;
  }

  return { mode, entries, reload, saveEntry, bookmark };
}
