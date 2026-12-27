# Connector readiness plan (service side)

- **Status:** Accepted by the owner, 2026-12-27. Depends on the vendor-modules design record (`docs/DECISION-VENDOR-MODULES.md`), which the owner has not yet accepted.
- **Owner:** Pavan Charak
- **Date:** 2026-12-27

## Goal

The hosted service can run every connector that is registered in core in test or staging mode, behind the same signed endpoint, without copying vendor logic into manifests.

## Current state

- Manifests exist for `httpbin` and Razorpay (one read-only capability: payment fetch).
- Razorpay refunds, Slack, GitHub, HubSpot and Zoho need checks a manifest cannot express, so they cannot run here yet.
- Paytm and Zerodha are not in this service.

## What this repository changes

1. **Module interface.** Implement the interface the design record proposes: the service verifies core's signature and destination, then calls a vendor module loaded from a pinned release of `parmana-connectors`.
2. **Pinning.** The module version is an exact release with a lockfile entry. A version change is a dependency change, reviewed like any other.
3. **Per-module tests.** Each module must pass its checklist from `parmana-connectors`, including refusing live keys unless the live-use decision is recorded.
4. **Credentials.** Vendor secrets are set only in this service's environment, never in core.

## Order

1. Owner accepts the design record and its three recommended answers.
2. Implement the interface with Razorpay refunds as the first module, in test mode only.
3. Add Slack, GitHub, HubSpot and Zoho, one at a time, each with its checklist passing.

## Owner decisions needed

- Accept the design record.
- Choose the deployment host, and confirm that the signature check runs before any module is called.
