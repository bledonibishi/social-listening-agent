import "server-only";

import { parseEnv } from "@neon/env";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

import neonConfig from "../../neon";

// Must match a bucket declared in neon.ts.
export const UPLOADS_BUCKET = "uploads";

let uploads: Files | undefined;

export function getUploads(): Files {
  if (!uploads) {
    const { storage } = parseEnv(neonConfig, [
      "AWS_ACCESS_KEY_ID",
      "AWS_SECRET_ACCESS_KEY",
      "AWS_ENDPOINT_URL_S3",
      "AWS_REGION",
    ]);
    uploads = new Files({
      adapter: neon({
        bucket: UPLOADS_BUCKET,
        endpoint: storage.endpoint,
        region: storage.region,
        accessKeyId: storage.accessKeyId,
        secretAccessKey: storage.secretAccessKey,
      }),
    });
  }
  return uploads;
}
