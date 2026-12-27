import { buildService } from "./build-service.js";

/**
 * Starts the execution service from environment variables. It exits with a
 * message, and a non-zero status, if any required setting is missing or invalid.
 */
async function main(): Promise<void> {
  const { config, service } = buildService(process.env);
  await service.listen(config.port, config.host);
  console.log(`execution service listening on port ${config.port}`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "unknown error";
  console.error(`execution service did not start: ${message}`);
  process.exit(1);
});
