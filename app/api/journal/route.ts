import type { NextRequest } from "next/server";
import { isId } from "../../entry-data";
import type { Entry } from "../../model";
import { attachSession, database, journalSession, json, publicEntry, readEntry, readImage, readRevision, sameOrigin } from "../../server-journal";

const PAGE_SIZE = 8;

export async function GET(request: NextRequest) {
  const sql = database();
  if (!sql) return json({ mode: "local", entries: [] });
  const cursor = request.nextUrl.searchParams.get("after");
  if (cursor !== null && !isId(cursor)) return json({ error: "Invalid journal page." }, 400);
  const session = journalSession(request, true)!;
  try {
    const rows = await sql`
      SELECT id, entry, revision FROM journal_entries
      WHERE owner_key = ${session.owner} AND (${cursor}::uuid IS NULL OR id > ${cursor}::uuid)
      ORDER BY id LIMIT ${PAGE_SIZE + 1}
    `;
    const response = json({
      mode: "neon",
      entries: rows.slice(0, PAGE_SIZE).map(row => publicEntry(row.entry as Entry, row.revision)),
      next: rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].id : null,
    });
    attachSession(request, response, session.token);
    return response;
  } catch {
    return json({ error: "The online journal is temporarily unavailable." }, 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const session = journalSession(request);
  const sql = database();
  if (!sql || !session) return json({ error: "Reopen the journal to restore your session." }, 401);
  if (Number(request.headers.get("content-length")) > 3_500_000) return json({ error: "This entry’s attachments are too large." }, 413);

  let form: FormData;
  let parsed: ReturnType<typeof readEntry>;
  try {
    form = await request.formData();
    const raw = form.get("entry");
    parsed = typeof raw === "string" ? readEntry(JSON.parse(raw)) : undefined;
  } catch {
    return json({ error: "The entry could not be read." }, 400);
  }
  if (!parsed) return json({ error: "Check that your entry has content and its text and image descriptions fit the limits." }, 400);
  const { entry, revision } = parsed;
  const ids = entry.images?.map(image => image.id) ?? [];
  const uploaded = [];
  for (const id of ids) {
    const files = form.getAll(id);
    if (!files.length) continue;
    const file = files[0];
    const image = files.length === 1 && file instanceof File ? await readImage(file) : undefined;
    if (!image) return json({ error: "Choose JPG, PNG, WebP or GIF images up to 1 MB each." }, 400);
    uploaded.push({ id, ...image });
  }

  try {
    const [saved] = await sql`
      WITH incoming AS (
        SELECT * FROM jsonb_to_recordset(${JSON.stringify(uploaded)}::jsonb) AS i(id uuid, type text, encoded text)
      ), saved AS (
        INSERT INTO journal_entries (owner_key, id, entry)
        SELECT ${session.owner}, ${entry.id}::uuid, ${JSON.stringify(entry)}::jsonb
        WHERE NOT EXISTS (
          SELECT 1 FROM unnest(${ids}::uuid[]) AS wanted(id)
          WHERE NOT EXISTS (SELECT 1 FROM incoming WHERE incoming.id = wanted.id)
            AND NOT EXISTS (
              SELECT 1 FROM journal_images WHERE owner_key = ${session.owner} AND entry_id = ${entry.id}::uuid AND id = wanted.id
            )
        )
        ON CONFLICT (owner_key, id) DO UPDATE
          SET entry = EXCLUDED.entry, revision = journal_entries.revision + 1
          WHERE journal_entries.revision = ${revision}
        RETURNING revision
      ), removed AS (
        DELETE FROM journal_images USING saved
          WHERE owner_key = ${session.owner} AND entry_id = ${entry.id}::uuid AND NOT (id = ANY(${ids}::uuid[]))
      ), added AS (
        INSERT INTO journal_images (owner_key, entry_id, id, media_type, image_bytes)
          SELECT ${session.owner}, ${entry.id}::uuid, id, type, decode(encoded, 'base64') FROM incoming CROSS JOIN saved
          ON CONFLICT (owner_key, entry_id, id) DO NOTHING
      )
      SELECT revision FROM saved
    `;
    if (!saved) return json({ error: "This entry changed elsewhere or an image is missing. Reopen the saved entry before making more changes." }, 409);
    return json({ entry: publicEntry(entry, saved.revision) });
  } catch {
    return json({ error: "The online journal could not save your entry. Your draft is still available." }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const sql = database();
  const session = journalSession(request);
  if (!sql || !session) return json({ error: "Reopen the journal to restore your session." }, 401);
  if (Number(request.headers.get("content-length")) > 2048) return json({ error: "Invalid bookmark." }, 400);
  const payload = await request.json().catch(() => null);
  if (!isId(payload?.id) || typeof payload.favourite !== "boolean" || !readRevision(payload.revision) || !payload.revision) {
    return json({ error: "Invalid bookmark." }, 400);
  }
  try {
    const [row] = await sql`
      UPDATE journal_entries SET entry = jsonb_set(entry, '{favourite}', to_jsonb(${payload.favourite}::boolean)), revision = revision + 1
      WHERE owner_key = ${session.owner} AND id = ${payload.id} AND revision = ${payload.revision}
      RETURNING entry, revision
    `;
    if (!row) return json({ error: "This entry changed elsewhere. Reload the journal to see the latest version." }, 409);
    return json({ entry: publicEntry(row.entry as Entry, row.revision) });
  } catch {
    return json({ error: "The bookmark could not be saved. Try again." }, 503);
  }
}
