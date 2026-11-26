import { connection } from "next/server";

import { getUploads, UPLOADS_BUCKET } from "@/lib/storage";

// Round-trips a small object through the uploads bucket: upload, download, verify, delete.
export async function GET() {
  await connection();
  const files = getUploads();
  const key = `healthcheck/${crypto.randomUUID()}.txt`;
  const body = `neon storage healthcheck ${new Date().toISOString()}`;
  try {
    await files.upload(key, body, { contentType: "text/plain" });
    const downloaded = await (await files.download(key)).text();
    const signedUrl = await files.url(key, { expiresIn: 60 });
    await files.delete(key);
    const stillExists = await files.exists(key);
    return Response.json({
      ok: downloaded === body && !stillExists,
      bucket: UPLOADS_BUCKET,
      key,
      roundTripMatched: downloaded === body,
      deleted: !stillExists,
      signedUrlHost: new URL(signedUrl).host,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
