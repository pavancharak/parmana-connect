# Decision: vendor modules run inside the connect service

- **Status:** Proposed. Not yet decided by the owner.
- **Date:** 2026-12-27
- **Decides:** how a vendor that needs checks a manifest cannot express (such as a Razorpay refund that must look up earlier refunds first) is run by `parmana-connect`.

## Context

`parmana-connect` runs a vendor from its JSON manifest. The runner makes one HTTP call per capability, with the credential, and returns the result. It cannot express:

1. a check before the action, such as looking up an earlier refund by receipt;
2. a vendor-specific header, such as Razorpay's refund idempotency header;
3. a refusal of live keys.

The vendor code in `parmana-connectors` already does all three, with tests. Razorpay refunds are the first case. Without a way to run that code, the service can only offer read-only Razorpay capabilities, and a manifest refund could pay out twice on a retry.

## Options

**A. Extend the manifest.** Add steps (lookup, then act), conditions and custom headers to the manifest format.

**B. Run vendor modules inside the service.** The service loads a vendor module from `parmana-connectors` through one interface. The manifest still describes simple vendors. A vendor that needs checks is a module.

**C. Do nothing.** Refunds stay in `parmana-connectors`, with no hosted endpoint.

## Decision (proposed): B

The safety checks are logic, and logic is tested as code. Under A, the same checks become configuration that no test runs against a real call path, and each unusual vendor adds format features. Under C, no vendor can be registered in core for an action that needs the checks.

## Consequences

- The service runs code from `parmana-connectors`, so that code needs the same review as core: the owner's review, and a code owner listed in `.github/CODEOWNERS`.
- The service grows, and it has more to keep patched.
- Each existing vendor connector needs an adapter that matches the module interface before it can run in the service.
- The service must still verify core's signature and the destination of each release before it calls a module. A module is never reached without that check.

## Conditions before any live vendor call

1. The module interface is written and reviewed, and the service checks signatures before it calls any module.
2. Each module refuses live keys unless live use is approved for that vendor.
3. Each module keeps its duplicate protection, and that protection is tested against the real call path, not only a fake.
4. The vendor credential is set only in the service's environment.
5. The first registration in core is test mode only.

## Open questions

- Which repository owns the module interface: `parmana-connect` or `parmana-connectors`?
- How is a module version pinned, so a change in `parmana-connectors` cannot change what a live release does without a new review?
- Who approves a new module: the owner alone, or a second reviewer?
