import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadManifest } from "../src/index.js";

const text = readFileSync(fileURLToPath(new URL("../manifests/razorpay.json", import.meta.url)), "utf8");
const result = loadManifest(text);

describe("the Razorpay manifest", () => {
  it("loads and passes the manifest rules", () => {
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.ok).toBe(true);
  });

  it("is read-only: no write capability and no refund", () => {
    if (!result.ok) throw new Error("manifest did not load");
    const writes = result.manifest.capabilities.filter((c) => c.effect === "write");
    expect(writes).toEqual([]);
    expect(result.manifest.capabilities.map((c) => c.id)).toEqual(["razorpay:payment-fetch"]);
  });

  it("sends the Basic authorization value in the Authorization header", () => {
    if (!result.ok) throw new Error("manifest did not load");
    expect(result.manifest.credential).toMatchObject({ type: "header", headerName: "Authorization" });
  });
});
