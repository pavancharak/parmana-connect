# Razorpay manifest

`razorpay.json` describes one read-only capability: `razorpay:payment-fetch`, a `GET` of `/v1/payments/{paymentId}`. It changes nothing in Razorpay.

## Credential

Razorpay uses HTTP Basic authentication with a key ID and key secret. The manifest's `header` credential sends the secret's value as the `Authorization` header unchanged. So the value stored in `RAZORPAY_AUTHORIZATION` must be the complete header value:

    Basic <base64 of "<key id>:<key secret>">

Store it as a secret. It is the key pair, encoded.

## Not in this manifest: refunds

The refund capability is not here, on purpose. The `parmana-connectors` Razorpay connector does three things a manifest cannot express:

1. It looks up earlier refunds by receipt before it creates one, so a retry cannot pay out twice.
2. It sends an idempotency header, `X-Refund-Idempotency`, with the refund.
3. It refuses live keys (`rzp_live_`) unless live use is approved.

A manifest `POST` would send one request with none of these. A retry after a timeout could create a second refund. Refunds should go through the connector until `parmana-connect` can express those checks.

## Test mode

Razorpay test and live keys use the same host. The manifest cannot tell them apart, so it cannot refuse a live key. Only a test-mode key (`rzp_test_`) should be stored in `RAZORPAY_AUTHORIZATION` until live use is approved.
