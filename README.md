# parmana-connect

`parmana-connect` connects an outside system to [Parmana](https://docs.parmanasystems.com), which decides whether an AI action may run. Once Parmana approves an action, this repository carries it out in the outside system, such as calling a web service, and reports the result back.

It has three parts:

1. **A connector manifest.** A YAML or JSON file that describes a web system and what it can do, such as `httpbin:get`. A new system needs a manifest, not new code.
2. **A connector service.** A small server with one main address, `POST /execute`, and a health check at `GET /health`. It accepts approved actions from Parmana, checks them, carries them out, and answers.
3. **An MCP server.** It makes each capability available to an AI assistant as a tool. Every tool call goes to Parmana first.

## What this repository does

Parmana checks the policy and the approval, then signs its decision and sends the approved action to this service. This service checks the signature and the details, carries out the call described in the manifest, and sends the result back to Parmana, which records it.

This service never decides policy, signs records or keeps the trust record. Those stay in Parmana core. It also never sees the AI assistant that asked for the action.

It has a second way in, using a bearer token with a signed authorization. That route is closed by default.

## How a request flows

```
assistant ──► Parmana API ──► decision + signature ──► parmana-connect ──► outside system
              (rules, approval)  (approval checked,       (checks the signature,   (the call in the
                                  record signed)           then carries it out)     manifest)
```

For the protocol, read [connect any external system](https://docs.parmanasystems.com/guides/connect-any-external-system). For the service in detail, read [the parmana-connect service](https://docs.parmanasystems.com/connectors/parmana-connect).

## Reads and writes

Each capability in a manifest is either a read or a write:

- **Read** (`effect: read`): gets information and changes nothing. It uses `GET` only, and the manifest refuses any other method. Inputs go in the web address.
- **Write** (`effect: write`): changes something in the outside system. It uses `POST`, `PUT`, `PATCH` or `DELETE`, and must list its inputs. `POST`, `PUT` and `PATCH` send the inputs in the body. `DELETE` sends them in the web address. A `GET` can never be a write.

Every capability runs only when Parmana releases it. The release is signed by Parmana core, so this service accepts it only if the signature checks out, it names this service as its destination, it hasn't expired, and it names a capability in the manifest. If the same release arrives again, the first answer is sent back and the action doesn't run twice.

Limits that apply to every call:

- The outside system's response is capped at 1 MB, and redirects are refused.
- Results over 16 KB are refused by Parmana core, so the service returns an error instead.
- The default time limit for the outside call is 10 seconds.
- The bearer-token route is refused while `PARMANA_RELEASE_ONLY` is `true`, which is the default. It can be opened only by setting `PARMANA_RELEASE_ONLY=false` on purpose.
- This path hasn't yet been run against a live Parmana core.

## Release checks

A signed release from Parmana core runs only if every check passes:

- Its signature checks out against the trusted key, and it names the default key.
- Its destination is this service.
- Its capability is in the manifest.
- Its issue time is no more than 30 seconds in the future.
- Its expiry hasn't passed, allowing 30 seconds of clock difference.
- Its expiry is after its issue time, and it lasts at most 60 seconds.

Parmana core issues every release with a 60-second life and only shortens it, so a longer one wasn't issued by Parmana. A release whose transaction has already run gets its first answer back, and doesn't run again.

## Quick start

You need Node.js 24 or later.

```bash
npm ci
npm run build
npm test
```

`npm test` runs the tests. The tests for the shared record store, which uses PostgreSQL, run only when `PARMANA_TEST_DATABASE_URL` is set. Without it, those tests are skipped and the rest run.

To start the connector service:

```bash
node --env-file=.env dist/main.js
```

`npm start` doesn't read `.env`, so use the command above if you rely on a `.env` file. The service listens on `127.0.0.1:8080` by default.

## Configuration

### The connector service

| Setting | Required | Default | What it is for |
| --- | --- | --- | --- |
| `PARMANA_SERVICE_BEARER_TOKEN` | Yes | none | A shared secret for signed authorizations. At least 32 characters |
| `PARMANA_PUBLIC_KEY_FILE` | One of this or `PARMANA_PUBLIC_KEY` | none | The path to Parmana's public key, in PEM format |
| `PARMANA_PUBLIC_KEY` | One of this or `PARMANA_PUBLIC_KEY_FILE` | none | The key itself, in PEM format on one line with `\n` between lines. For hosts with no filesystem, such as Vercel. Setting both forms is refused |
| `PARMANA_CONNECTOR_MANIFEST` | One of this or `PARMANA_CONNECTOR_MANIFEST_JSON` | none | The path to the manifest, in JSON or YAML |
| `PARMANA_CONNECTOR_MANIFEST_JSON` | One of this or `PARMANA_CONNECTOR_MANIFEST` | none | The manifest itself, as JSON on one line. Setting both forms is refused |
| The manifest's `secretRef` | Yes | none | The name of the environment variable that holds the outside system's password |
| `PARMANA_POLICY_DIR` | No | none | Not read by the service, which executes signed releases and never loads policies. `doctor` still checks for it; see [DOCTOR.md](docs/DOCTOR.md) |
| `PARMANA_RELEASE_AUDIENCE` | For releases | unset | The service's address as registered in Parmana, for example `https://service.example.com/execute`. Must be `https` |
| `PARMANA_EXPECTED_KEY_FINGERPRINT` | Yes, while release-only is on | unset | Pins the key. The service won't start unless the key in `PARMANA_PUBLIC_KEY_FILE` has this `sha256:` fingerprint. Use the value you checked through a second channel |
| `PARMANA_ALLOW_UNPINNED_KEY` | No | unset | Set to `true` only for local development, to start without a key pin. Never set it in production |
| `PARMANA_RELEASE_ONLY` | No | `true` | Keep `true`. Set `false` only to open the bearer-token route, which isn't tied to a connector identity. Requires `PARMANA_RELEASE_AUDIENCE` |
| `PARMANA_EXPECTED_AUDIENCE` | No | unset | Pins the address. The service won't start unless `PARMANA_RELEASE_AUDIENCE` matches this value exactly |
| `PARMANA_NONCE_STORE` | No | `postgres` | `postgres` shares the used-release record and each release's first answer across copies of the service. `memory` is for one copy only. Run `npm run migrate` to create the tables |
| `PARMANA_DATABASE_URL` | With `postgres` | none | The connection string for the shared record |
| `PARMANA_SERVICE_PORT` | No | `8080` | The port to listen on |
| `PARMANA_SERVICE_HOST` | No | `127.0.0.1` | The address to listen on. Use `0.0.0.0` on a hosted service |
| `PARMANA_CONNECTOR_TIMEOUT_MS` | No | `10000` | The time limit for the outside call |

The service won't start if a required setting is missing. The error names the setting, never its value.

### The MCP server

| Setting | Required | What it is for |
| --- | --- | --- |
| `PARMANA_API_URL` | Yes | Parmana's API address. Must be `https` |
| `PARMANA_API_KEY` | Yes | The caller's key for that API |
| `PARMANA_AUTHORITY_ID` | Yes | The authority the calls are made under |
| `PARMANA_AUTHORITY_TYPE` | Yes | One of `USER`, `ROLE`, `SERVICE` or `ORGANIZATION` |
| `PARMANA_PRINCIPAL_ID` | Yes | The person or system the calls are made for |
| `PARMANA_AUTHORIZATION_ID` | Yes | The authorization the calls belong to |
| `PARMANA_AUTHORIZATION_PURPOSE` | Yes | A short sentence saying why the actions are requested |
| `PARMANA_CONNECTOR_MANIFEST` | Yes | The path to the manifest whose capabilities become tools |
| `PARMANA_SOURCE_SYSTEM` | No | Defaults to `parmana-connect` |
| `PARMANA_SUBMITTED_BY` | No | Defaults to the principal |

Start the MCP server with `npm run mcp`.

### Check the setup before you start

Run `npm run doctor` before starting the service. It runs every check at once and lists every problem, each with a fix. It never prints a secret.

Set `PARMANA_EXPECTED_KEY_FINGERPRINT` and `PARMANA_EXPECTED_AUDIENCE` to pin the key and the address. With both set, the service refuses to start if either one differs. The key pin is required while release-only is on, which is the default. The address pin is optional. Without it, `doctor` warns that the address wasn't compared.

#### What doctor checks offline

- Node.js 24 or later.
- The bearer token: present, at least 32 characters, and not a repeated character.
- The policy folder: set, and it exists.
- The public key file: holds a public Ed25519 key, not a private one, and matches the pinned fingerprint when release-only is on.
- The manifest, and that its outside-system password is set.
- The release address: present, `https`, and equal to the pinned address if one is set.
- The record store, the port and the time limit.
- Every `PARMANA_` setting. A name that nothing reads is reported, with the closest real name as a suggestion.

#### Online checks

Add `--online` to also check against Parmana core and the database:

```bash
npm run doctor -- --online
```

- **Parmana core key.** Fetches the key Parmana core publishes for `PARMANA_CORE_KEY_ID` (default `default`) from `PARMANA_CORE_URL`, and compares it with `PARMANA_PUBLIC_KEY_FILE`. Set `PARMANA_CORE_URL` to the Parmana core API, not another site.
- **Clock.** Compares this machine's clock with the time Parmana core sends. A difference of more than 30 seconds fails.
- **Database.** Connects to `PARMANA_DATABASE_URL` and checks that the table exists, and that the database user can add and remove rows. It reads the permissions only and writes no rows. Only the error code is printed, never the connection string.

A check that can't run because a setting is missing shows a warning, not a failure.

#### What doctor doesn't check

- **Other database permissions.** It confirms the database is reachable, the table exists, and that adding and removing rows is allowed. It doesn't check anything else.
- **Clock accuracy.** The clock is compared with Parmana core's. That's good enough to catch drift, but it isn't checked against a trusted time source. Keep automatic time sync on.
- **Registration.** `doctor` doesn't check that the connector is registered in Parmana core. Registration is a separate step, not a setting.

## Deploying

[`docs/SETUP.md`](docs/SETUP.md) has the full steps for a Windows computer and for Render's free tier, including the environment settings and secret files. On a hosted service, set `PARMANA_SERVICE_HOST=0.0.0.0`, set the health check path to `/health`, and register the exact `/execute` address in Parmana as the endpoint.

## Reference

- The `POST /execute` details, with every check, answer, status code and limit: [docs/API.md](docs/API.md).
- The manifest format, its rules, and what the generic connector does with each capability: [docs/MANIFEST.md](docs/MANIFEST.md).

## Documentation

| Document | Read it for |
| --- | --- |
| [Setup](docs/SETUP.md) | Running the service on your computer and deploying it to Render, step by step |
| [Local keys](docs/LOCAL-KEYS-RUNBOOK.md) | Where keys are kept, how they are made, changed and checked, and the errors they cause |
| [Execution service](docs/EXECUTION-SERVICE.md) | What the service checks, how it is set up, and its known limits |
| [End-to-end guide](docs/END-TO-END.md) | How the pieces fit together, from manifest to signed record |
| [MCP server](docs/MCP-SERVER.md) | The tools, how to set them up, and what an assistant sees for each outcome |
| [Goals and design](docs/OBJECTIVE.md) | The goal, the open decisions and the order of building |
| [Beginner's guide](docs/PARMANA-BEGINNERS-BOOK.md) | A step-by-step guide for a new developer, with the expected results |
| [Progress report](docs/PROGRESS-REPORT.md) | What is done, why, and what is still to do |
| [Process record](docs/PROCESS-RECORD.md) and [full process guide](docs/FULL-PROCESS-GUIDE.md) | The full history of the setup, and its commands |

## Layout

| Path | What it holds |
| --- | --- |
| `schema/manifest.schema.json` | The format rules for manifests |
| `src/manifest.ts` | Loads and checks manifests |
| `src/connector.ts` | The generic connector, which runs a manifest's capabilities over the web |
| `src/execution-service.ts` | The service's main address. It checks a signed release or a signed authorization, then runs the connector |
| `src/external-release.ts` | Checks Parmana's signed releases: signature, destination, expiry and reuse |
| `src/postgres-nonce-store.ts` | The shared used-release record, kept in PostgreSQL |
| `src/mcp-tools.ts`, `src/mcp-server.ts` | The MCP tools built from the manifest's capabilities |
| `src/parmana-client.ts` | The web client for Parmana's API |
| `src/config.ts`, `src/mcp-config.ts` | Reads the settings and refuses invalid values |
| `src/main.ts`, `src/mcp-main.ts`, `src/migrate.ts` | The entry points |
