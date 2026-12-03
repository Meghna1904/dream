import type { NextRequest } from "next/server";
import { isId } from "../../../../../entry-data";
import { database, journalSession, json } from "../../../../../server-journal";

export async function GET(request: NextRequest, { params }: { params: Promise<{ entryId: string; imageId: string }> }) {
  const { entryId, imageId } = await params;
  const sql = database();
  const session = journalSession(request);
  if (!sql || !session || !isId(entryId) || !isId(imageId)) return json({ error: "Image unavailable." }, 404);
  try {
    const [image] = await sql`
      SELECT media_type, encode(image_bytes, 'base64') AS encoded FROM journal_images
      WHERE owner_key = ${session.owner} AND entry_id = ${entryId} AND id = ${imageId}
    `;
    if (!image) return json({ error: "Image unavailable." }, 404);
    return new Response(new Uint8Array(Buffer.from(image.encoded, "base64")), {
      headers: { "Content-Type": image.media_type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  } catch {
    return json({ error: "Image temporarily unavailable." }, 503);
  }
}
