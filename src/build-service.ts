import { readFileSync } from "node:fs";

import { Pool } from "pg";

import { ConfigError, loadServiceConfig } from "./config.js";
import { createGenericConnector } from "./connector.js";
import { createExecutionService } from "./execution-service.js";
import { PostgresReleaseLedger } from "./release-ledger.js";
import { PostgresNonceStore } from "./postgres-nonce-store.js";

/**
 * Builds the execution service from environment variables. Used by the
 * long-running process (main.ts) and by the Vercel function (serverless.ts), so
 * both run the same code. Throws a ConfigError, naming the variable, if a
 * required setting is missing or invalid.
 */
export function buildService(env: NodeJS.ProcessEnv) {
  const config = loadServiceConfig(env, {
    readFile: (path) => readFileSync(path, "utf8"),
  });

  const connector = createGenericConnector(config.manifest);
  const pool =
    config.nonceStore === "postgres" && config.databaseUrl !== undefined
      ? new Pool({ connectionString: config.databaseUrl, max: 2 })
      : undefined;
  const nonceStore = pool !== undefined ? new PostgresNonceStore(pool) : undefined;
  const releaseLedger = pool !== undefined ? new PostgresReleaseLedger(pool) : undefined;

  return {
    config,
    service: createExecutionService({
      bearerToken: config.bearerToken,
      releaseAudience: config.releaseAudience,
      releaseOnly: config.releaseOnly,
      publicKey: config.publicKey,
      connector,
      resolveCredential: () => {
        const value = env[config.credentialVariable];
        if (value === undefined || value === "") {
          throw new ConfigError(`${config.credentialVariable} is not set`);
        }
        return value;
      },
      credentialId: config.credentialVariable,
      timeoutMs: config.timeoutMs,
      nonceStore,
      releaseLedger,
    }),
  };
}
