import "server-only";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";

import { getPool } from "./pool";
import * as schema from "./schema";

let db: NodePgDatabase<typeof schema> | undefined;

/** Typed Drizzle client on top of the shared Postgres pool. */
export function getDb(): NodePgDatabase<typeof schema> {
  if (!db) {
    db = drizzle({ client: getPool(), schema });
  }
  return db;
}

export { schema };
