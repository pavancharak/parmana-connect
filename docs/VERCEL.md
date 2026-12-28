# Deploying parmana-connect on Vercel

This guide covers the production deployment of the execution service on Vercel. It names variables but never gives their values. Keep every secret in the Vercel dashboard, never in the repository or in chat.

## How it deploys

- Vercel deploys the `main` branch of `pavancharak/parmana-connect`. A merged pull request starts a new production build.
- The build runs `npm run build`. `api/index.ts` serves every request through `dist/serverless.js`, and `vercel.json` routes all paths to it.
- The service code is the same as the container build. See `src/build-service.ts`.

## Environment variables (Production only)

Set these under Settings → Environment Variables, for the **Production** environment only.

| Variable | What it must contain |
| --- | --- |
| `PARMANA_SERVICE_BEARER_TOKEN` | A random string of at least 32 characters. Core must send the same value. |
| `PARMANA_DATABASE_URL` | The Postgres connection string for the nonce store. Use the service's own role, not the owner role. |
| `PARMANA_NONCE_STORE` | `postgres` |
| `PARMANA_RELEASE_ONLY` | `true` |
| `PARMANA_RELEASE_AUDIENCE` | The exact URL of the `/execute` endpoint, for example `https://parmana-connect.vercel.app/execute`. Core must sign releases for this audience. |
| `PARMANA_EXPECTED_KEY_FINGERPRINT` | The `sha256:` fingerprint of the release-signing public key. The service refuses to start if the key does not match. |
| `PARMANA_PUBLIC_KEY` | The release-signing public key in PEM, on one line with `\n` between the lines. Do not set `PARMANA_PUBLIC_KEY_FILE` as well. |
| `PARMANA_CONNECTOR_MANIFEST_JSON` | The connector manifest as one line of JSON. Do not set `PARMANA_CONNECTOR_MANIFEST` as well. |
| The credential named in the manifest, for example `RAZORPAY_AUTHORIZATION` | The full authorization header value, for example `Basic <base64 of key_id:key_secret>`. Mark it Sensitive. |

Only the public key and the manifest are not secret. The bearer token, the database URL and every vendor credential are secrets.

## Protection bypass

Deployment Protection (Vercel Authentication) is on, so requests without the bypass return a login page. To call the service from automation, send the Protection Bypass for Automation secret in the `x-vercel-protection-bypass` header.

- Create the secret under Settings → Deployment Protection.
- Store it in the dashboard and in core's production configuration only.
- Rotate it after any exposure. Delete the old secret when the new one is in use.

## Checks after a deploy

Run these after each production deploy. Replace the placeholders; never paste a real secret into a shared log.

```bash
curl -i -H "x-vercel-protection-bypass: <BYPASS_SECRET>" https://parmana-connect.vercel.app/health
```

Expected: HTTP 200 with `{"status":"UP"}`.

```bash
curl -i -X POST https://parmana-connect.vercel.app/execute -H "content-type: application/json" -d "{}"
```

Expected: HTTP 403 with `release-only: send a signed release from parmana-core`. An unsigned request must never succeed.

If `/health` returns HTTP 500 with `service is not configured`, the detail names the variable that is missing or invalid. Set it in the dashboard and redeploy. The detail never shows a value.

## Redeploying

Vercel only deploys a commit once. To run the latest `main` again:
1. Open the project's Deployments tab.
2. Open the latest deployment from `main`, and choose Redeploy.

The Hobby plan has a build limit. If a deployment fails with `Deployment rate limited`, wait for the limit to reset (Vercel reports the retry time), or upgrade the plan. A failed build leaves the previous deployment live.

## Known gaps

- `doctor` still requires `PARMANA_POLICY_DIR` to exist. The service does not need it. The fix belongs in `src/doctor.ts`.
- The end-to-end test with a real signed release from core has not been run.
- Rotate the bypass secret if it was ever shared outside the dashboard.
