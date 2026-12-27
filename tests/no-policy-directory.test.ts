import { generateKeyPairSync } from "node:crypto";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildService } from "../src/build-service.js";
import { fingerprintOf } from "../src/fingerprint.js";

// This file deliberately never sets PARMANA_POLICY_DIR. The service executes signed releases
// and never loads policies, so it must build without the directory.
describe("service start without a policy directory", () => {
  it("builds the execution service when PARMANA_POLICY_DIR is unset", () => {
    const { publicKey } = generateKeyPairSync("ed25519");
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const dir = mkdtempSync(join(tmpdir(), "parmana-no-policy-"));
    const keyPath = join(dir, "parmana.pem");
    const manifestPath = join(dir, "manifest.json");
    writeFileSync(keyPath, pem);
    writeFileSync(
      manifestPath,
      JSON.stringify({
        system: "example",
        baseUrl: "https://api.example.com",
        apiVersion: "v1",
        credential: { type: "bearer", secretRef: "EXAMPLE_TOKEN" },
        capabilities: [
          { id: "example:item-fetch", method: "GET", path: "/items/{itemId}", effect: "read", input: { itemId: { type: "string", required: true } } },
        ],
      }),
    );

    const env: Record<string, string | undefined> = {
      PARMANA_SERVICE_BEARER_TOKEN: "a".repeat(32),
      PARMANA_PUBLIC_KEY_FILE: keyPath,
      PARMANA_CONNECTOR_MANIFEST: manifestPath,
      PARMANA_NONCE_STORE: "memory",
      PARMANA_RELEASE_AUDIENCE: "https://parmana-connect.example.com/execute",
      PARMANA_RELEASE_ONLY: "true",
      PARMANA_EXPECTED_KEY_FINGERPRINT: fingerprintOf(publicKey),
      EXAMPLE_TOKEN: "upstream-token",
    };
    delete env.PARMANA_POLICY_DIR;

    const built = buildService(env);
    expect(built.service.handle).toBeTypeOf("function");
  });
});
