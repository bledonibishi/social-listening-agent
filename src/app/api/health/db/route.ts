import { connection } from "next/server";

import { getPool } from "@/server/db/pool";

export async function GET() {
  await connection();
  try {
    const { rows } = await getPool().query<{ now: Date; version: string }>(
      "select now() as now, version() as version",
    );
    return Response.json({ ok: true, ...rows[0] });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
