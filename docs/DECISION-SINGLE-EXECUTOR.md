# Decision: one executor, with vendor code inside it

- **Status:** Accepted by the owner, 2026-12-28. The renaming is still to do (step 4).
- **Supersedes:** the pinned-library part of `docs/DECISION-VENDOR-MODULES.md` (option B, open questions 1 and 2). The rest of that record stands.
- **Name:** Parmana Executor (this repository, renamed after the code merge).

## Decision

Two services only:

1. **Parmana Core** (`parmana-core`) decides. It checks policy, requires approval, and signs each release.
2. **Parmana Executor** (`parmana-connect`, to be renamed) acts. It verifies core's signature, audience, destination and expiry, records each release as used, and then calls the vendor. All vendor code lives in this repository, in one folder per vendor.

`parmana-connectors` is retired as a repository. Its vendor code moves into the executor. Its Vercel project has already been deleted.

## Why

- One runner and one set of checks. A vendor cannot be called without passing them.
- No pinned release to keep in step, and no second repository to review for each vendor change.
- The current state is already two live services plus a retired one, so the design matches what runs.

## Trade-offs

- Vendor code and the runner share one review and one deployment. A bad vendor change can stop every vendor. The mitigation is tests per vendor, and a vendor folder that imports only its own code and the shared contract.
- The executor grows with each vendor. Keep each vendor's code in its own folder so it can be removed cleanly.

## Plan

1. Move the Razorpay connector into `src/vendors/razorpay/`, with its tests. Keep its duplicate protection and its live-key refusal.
2. Add the check order: signature, audience, destination, expiry, used-release record, then the vendor call.
3. Run the refund path end to end in test mode: a repeated release returns the same refund, live keys are refused, and an unsigned request never reaches the vendor code.
4. Rename the repository and its Vercel project to `parmana-executor`, and update the URLs in core's configuration and the docs.
5. Add the other vendors one at a time, each in its own folder, each with its own tests.

## Conditions (unchanged from the accepted record)

1. Live keys are refused unless live use is approved for that vendor.
2. Each vendor keeps its duplicate protection, tested against the real call path.
3. The vendor credential is set only in the executor's environment.
4. The first registration in core is test mode only.

## Open questions

1. **Accepted** on 2026-12-28, replacing the pinned library.
2. **Rename after the code merge**, so the URLs don't change mid-work. Accepted with the design.
