"use client";

import { useEffect, useState } from "react";
import { IMAGE_BYTES, IMAGE_LIMIT, type JournalImage } from "./entry-data";
import { Icon } from "./ornaments";

function imageStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("between-worlds-images", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("images");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction("images", mode);
      const request = action(transaction.objectStore("images"));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

export function loadDraftImage(id: string) {
  return imageStore<Blob | undefined>("readonly", store => store.get(id));
}

export function removeDraftImage(id: string) {
  return imageStore("readwrite", store => store.delete(id));
}

export function pastedImages(transfer: DataTransfer) {
  const files = Array.from(transfer.files).filter(file => file.type.startsWith("image/"));
  if (files.length) return files;
  return Array.from(transfer.items).flatMap(item => {
    if (item.kind !== "file" || !item.type.startsWith("image/")) return [];
    const file = item.getAsFile();
    return file ? [file] : [];
  });
}

export async function readClipboardImages() {
  const items = await navigator.clipboard.read();
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find(value => value.startsWith("image/"));
    if (!type) continue;
    const blob = await item.getType(type);
    files.push(new File([blob], "Pasted image." + type.split("/")[1], { type }));
  }
  return files;
}

async function prepareImage(file: File) {
  if (file.size > 32 * IMAGE_BYTES) throw new Error("Choose an image under 32 MB.");
  if (file.type === "image/gif") {
    if (file.size > IMAGE_BYTES) throw new Error("Choose a GIF under 1 MB to keep its animation.");
    return file;
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error("This image could not be opened. Try a JPG, PNG, WebP or GIF."); });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the image.");
    for (const [edge, quality] of [[1600, .85], [1200, .75], [960, .65]]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= IMAGE_BYTES) return blob;
    }
    throw new Error("This photo is too large after resizing. Choose a smaller image.");
  } finally { URL.revokeObjectURL(url); }
}

export async function addDraftImages(files: File[]) {
  const images: JournalImage[] = [];
  const errors: string[] = [];
  for (const file of files) {
    try {
      const blob = await prepareImage(file);
      const id = crypto.randomUUID();
      try { await imageStore("readwrite", store => store.put(blob, id)); }
      catch { throw new Error("Your browser could not save this image. Check device storage and try again."); }
      images.push({ id, description: "" });
    } catch (error) {
      errors.push(file.name + " — " + (error instanceof Error ? error.message : "The image could not be added."));
    }
  }
  return { images, errors };
}

export function EntryImage({ entryId, image, index, preview, eager }: { entryId: string; image: JournalImage; index: number; preview?: boolean; eager?: boolean }) {
  const [localSource, setLocalSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (image.remote) return;
    let active = true;
    let source: string | undefined;
    loadDraftImage(image.id).then(blob => {
      if (!active) return;
      if (!blob) { setFailed(true); return; }
      source = URL.createObjectURL(blob);
      setLocalSource(source);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (source) URL.revokeObjectURL(source);
    };
  }, [image.id, image.remote]);
  if (failed) return <span className="image-unavailable">Image unavailable.</span>;
  const src = image.remote ? `/api/journal/image/${entryId}/${image.id}` : localSource;
  if (!src) return <span className="image-unavailable">Loading image…</span>;
  // The browser must request private images directly with its session cookie.
  return <img src={src} alt={preview ? "" : image.description || `Dream image ${index + 1}`} loading={preview || eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)}/>;
}

export function ImageEditor({ entryId, images, busy, onSelect, onPasteImages, onChange }: {
  entryId: string;
  images: JournalImage[];
  busy: boolean;
  onSelect: (files: File[]) => void;
  onPasteImages?: () => void;
  onChange: (images: JournalImage[]) => void;
}) {
  return <fieldset className="image-editor" tabIndex={-1}>
    <legend>Images <span>(optional)</span></legend>
    <p id="image-limit">Add up to {IMAGE_LIMIT} images. You can also copy an image and paste it into this editor.</p>
    {!!images.length && <div className="image-edit-list">{images.map((image, index) => <div className="image-edit-row" key={image.id}>
      <EntryImage entryId={entryId} image={image} index={index} preview/>
      <label>Image {index + 1} description<input value={image.description} maxLength={200} placeholder="Describe the image" disabled={busy} onChange={event => onChange(images.map(item => item.id === image.id ? { ...item, description: event.target.value } : item))}/></label>
      <button type="button" className="text-button remove-image" aria-label={`Remove image ${index + 1}`} disabled={busy} onClick={() => onChange(images.filter(item => item.id !== image.id))}><Icon name="close" size={18}/></button>
    </div>)}</div>}
    {images.length < IMAGE_LIMIT && <div className="image-editor-actions">
      <label className="button image-picker"><Icon name="upload" size={17}/><span>{busy ? "Preparing images…" : "Add images"}</span>
        <input aria-label="Add images" aria-describedby="image-limit" type="file" accept="image/*" multiple disabled={busy} onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onSelect(files);
        }}/>
      </label>
      {onPasteImages && <button type="button" className="button image-paste" disabled={busy} onClick={onPasteImages}>Paste image</button>}
    </div>}
  </fieldset>;
}
