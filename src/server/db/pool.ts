import "server-only";

import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

import neonConfig from "../../../neon";

// Pooled connection (DATABASE_URL, PgBouncer) for app traffic.
// Use DATABASE_URL_UNPOOLED for migrations and session-level work.
let pool: Pool | undefined;

export function getPool(): Pool {
  if (!pool) {
    const { postgres } = parseEnv(neonConfig, ["DATABASE_URL"]);
    pool = new Pool({ connectionString: postgres.databaseUrl });
    // On Vercel Fluid compute, lets idle clients close before the instance suspends.
    attachDatabasePool(pool);
  }
  return pool;
}
