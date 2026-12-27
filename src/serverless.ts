import type { IncomingMessage, ServerResponse } from "node:http";

import { buildService } from "./build-service.js";

type Built = ReturnType<typeof buildService>;

// Built once per warm instance. A failed build is not cached, so a fixed setting takes effect on the next request.
let built: Built | undefined;

function getService(): Built {
  if (built === undefined) {
    built = buildService(process.env);
  }
  return built;
}

function fail(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(body));
}

/**
 * Vercel function entry point. Every request is routed here by vercel.json, and
 * the same request handler as the long-running process runs it.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let service: Built["service"];
  try {
    service = getService().service;
  } catch (err: unknown) {
    // The message names a missing setting, never its value.
    const message = err instanceof Error ? err.message : "configuration error";
    fail(res, 500, { error: "service is not configured", detail: message });
    return;
  }
  try {
    await service.handle(req, res);
  } catch {
    fail(res, 500, { error: "internal error" });
  }
}
