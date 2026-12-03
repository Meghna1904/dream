import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextRequest, NextResponse } from "next/server";
import { IMAGE_BYTES, IMAGE_LIMIT, isId } from "./entry-data";
import { hasDetails, observations, type DreamDetails, type Observation } from "./dream-details";
import type { Entry } from "./model";

const cookieName = "between-worlds-journal";

export function database() {
  return process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : undefined;
}

export function journalSession(request: NextRequest, create = false) {
  const previous = request.cookies.get(cookieName)?.value;
  const token = previous && /^[a-f0-9]{64}$/.test(previous) ? previous : create ? randomBytes(32).toString("hex") : undefined;
  if (!token) return;
  return { token, owner: createHash("sha256").update(token).digest("hex") };
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function attachSession(request: NextRequest, response: NextResponse, token: string) {
  response.cookies.set(cookieName, token, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return origin === request.nextUrl.origin && request.headers.get("sec-fetch-site") !== "cross-site";
}

export function publicEntry(entry: Entry, revision: number): Entry {
  return { ...entry, revision, images: entry.images?.map(image => ({ ...image, remote: true })) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function readRevision(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value >= 0 && value <= 2_147_483_646;
}

function readDetails(value: unknown): DreamDetails | undefined {
  if (value === undefined) return {};
  if (!isRecord(value) || Buffer.byteLength(JSON.stringify(value)) > 80_000) return;
  const details: DreamDetails = {};
  for (const key of ["label", "time", "analysis", "reflection"] as const) {
    const text = value[key];
    if (text === undefined) continue;
    if (typeof text !== "string" || (key === "label" || key === "time") && text.length > 120) return;
    if (text.trim()) details[key] = text.trim();
  }
  if (value.scenes !== undefined) {
    if (!Array.isArray(value.scenes) || value.scenes.length > 30) return;
    const ids = new Set<string>();
    const scenes: NonNullable<DreamDetails["scenes"]> = [];
    for (const scene of value.scenes) {
      if (!isRecord(scene) || !isId(scene.id) || ids.has(scene.id) || typeof scene.heading !== "string" || scene.heading.length > 160 || typeof scene.body !== "string") return;
      ids.add(scene.id);
      if (scene.heading.trim() || scene.body.trim()) scenes.push({ id: scene.id, heading: scene.heading.trim(), body: scene.body.trim() });
    }
    if (scenes.length) details.scenes = scenes;
  }
  if (value.observations !== undefined) {
    if (!isRecord(value.observations)) return;
    const notes: NonNullable<DreamDetails["observations"]> = {};
    for (const key of Object.keys(observations) as Observation[]) {
      const text = value.observations[key];
      if (text === undefined) continue;
      if (typeof text !== "string") return;
      if (text.trim()) notes[key] = text.trim();
    }
    if (Object.keys(notes).length) details.observations = notes;
  }
  return details;
}

export function readEntry(value: unknown) {
  if (!isRecord(value)) return;
  const { id, date, title, body, themes, favourite, fragment, recorded = [], images = [], revision = 0 } = value;
  if (!isId(id) || typeof date !== "string" || typeof title !== "string" || title.length > 200 ||
      typeof body !== "string" || Buffer.byteLength(body) > 120_000 || typeof favourite !== "boolean" ||
      (fragment !== undefined && typeof fragment !== "boolean") || !readRevision(revision) ||
      !Array.isArray(themes) || themes.length > 50 || !themes.every(tag => typeof tag === "string" && tag.length <= 100) ||
      !Array.isArray(recorded) || recorded.length > 200 || !recorded.every(isId) ||
      !Array.isArray(images) || images.length > IMAGE_LIMIT || !images.every(image => isRecord(image) && isId(image.id) && typeof image.description === "string" && image.description.length <= 200)) return;
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const time = new Date(date + "T00:00:00.000Z");
    if (!Number.isFinite(time.getTime()) || time.toISOString().slice(0, 10) !== date) return;
  }
  const details = readDetails(value.details);
  if (!details || !body.trim() && !recorded.length && !images.length && !hasDetails(details)) return;
  const metadata = images.map(image => ({ id: image.id as string, description: (image.description as string).trim() }));
  if (new Set(metadata.map(image => image.id)).size !== metadata.length) return;
  const entry: Entry = { id, date, title, body, themes, favourite, fragment, recorded, images: metadata, details: Object.keys(details).length ? details : undefined };
  return { entry, revision };
}

export async function readImage(file: File) {
  if (!file.size || file.size > IMAGE_BYTES) return;
  const bytes = Buffer.from(await file.arrayBuffer());
  let type: string | undefined;
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) type = "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) type = "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") type = "image/webp";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) type = "image/gif";
  if (type && file.type === type) return { type, encoded: bytes.toString("base64") };
}
