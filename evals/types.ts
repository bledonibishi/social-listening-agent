import type { lifeEventEnum } from "../src/server/db/schema";

export type LifeEvent = (typeof lifeEventEnum.enumValues)[number];
