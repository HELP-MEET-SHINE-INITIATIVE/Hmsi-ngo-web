# HMSI v2 Email Webhook Migration Package

This document contains a provider-facing notification template and an internal readiness checklist for migrating third-party email webhook providers from the legacy v1 HMAC format to the replay-resistant v2 format.

---

## 1. Provider notification email template

### Subject

**Action required: HMSI email webhook security upgrade to v2**

### Email body

Hello [Provider/Partner Team],

Help Meet Shine Initiative (HMSI) is upgrading the security of its inbound email webhook integration. The upgrade adds timestamp validation, event-level idempotency, and replay protection while preserving the existing endpoint and shared secret.

Please update your webhook sender to use the v2 signing format before **[migration deadline, UTC]**.

### Endpoint

```text
POST https://www.hmsi.org.ng/api/v1/inbox/webhooks/email
```

### Required v2 headers

```http
Content-Type: application/json
X-HMSI-Email-Signature-Version: 2
X-HMSI-Email-Timestamp: <current-unix-time-in-seconds>
X-HMSI-Email-Event-ID: <stable-unique-provider-event-id>
X-HMSI-Email-Signature: <lowercase-hex-hmac-sha256>
```

### Signature calculation

Use the existing HMSI webhook secret. Do not rotate the secret as part of this format migration.

Construct the exact signing input as:

```text
<timestamp>.<event_id>.<exact_raw_request_body>
```

Then calculate:

```text
HMAC-SHA256(INBOX_EMAIL_WEBHOOK_SECRET, signing_input)
```

Encode the digest as lowercase hexadecimal and send it in `X-HMSI-Email-Signature`.

The request body must be signed exactly as transmitted. Do not parse, reserialize, pretty-print, reorder fields, change whitespace, or alter line endings after calculating the signature.

### Example Python sender

```python
import hashlib
import hmac
import json
import time
import uuid
import requests

endpoint = "https://www.hmsi.org.ng/api/v1/inbox/webhooks/email"
secret = "<HMSI_WEBHOOK_SECRET>"

event_id = str(uuid.uuid4())
timestamp = str(int(time.time()))
payload = {
    "provider": "<provider-name>",
    "from": "sender@example.org",
    "subject": "Community coordination",
    "message_id": "<provider-message-id@example.org>",
    "text": "Please contact our operations team."
}

raw_body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
signing_input = f"{timestamp}.{event_id}.".encode("utf-8") + raw_body
signature = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).hexdigest()

response = requests.post(
    endpoint,
    data=raw_body,
    headers={
        "Content-Type": "application/json",
        "X-HMSI-Email-Signature-Version": "2",
        "X-HMSI-Email-Timestamp": timestamp,
        "X-HMSI-Email-Event-ID": event_id,
        "X-HMSI-Email-Signature": signature,
    },
    timeout=15,
)
```

### Event ID and retries

Generate one unique event ID for each provider delivery event. Reuse that exact event ID for all transport retries of the same event.

Do not generate a new event ID merely because the first attempt received a timeout or temporary network failure. A changed event ID represents a new delivery event and may be accepted as a new message.

The provider message ID should remain stable where supported. HMSI uses it as the preferred message-level identifier; otherwise, the event ID is used as a namespaced idempotency fallback.

### Timestamp requirements

HMSI accepts timestamps within **±5 minutes** of HMSI server time. Requests outside this window are rejected. Use synchronized UTC system time through a reliable NTP service.

### Payload limit

The complete UTF-8 request body must be no larger than **100,000 bytes**. Requests above this limit are rejected with HTTP `413`.

### Response handling

| HTTP status | Meaning | Provider action |
|---|---|---|
| `201` | New message accepted | Mark delivery successful; do not retry |
| `200` | Duplicate/idempotent retry accepted | Mark delivery successful; do not retry |
| `400` | Invalid JSON, timestamp, version, or replay headers | Correct the request; do not blindly retry |
| `401` | Invalid signature or legacy v1 disabled | Check secret, signing bytes, headers, and migration state |
| `413` | Payload exceeds 100 KB | Reduce the payload; do not retry unchanged |
| `503` | HMSI or inbox configuration temporarily unavailable | Retry with the same event ID using backoff |
| Network timeout/5xx | Delivery uncertain or temporarily unavailable | Retry with the same event ID and exponential backoff |

Recommended retry delays are approximately 30 seconds, 2 minutes, 10 minutes, and 30 minutes, subject to your provider’s delivery policy.

### Migration timeline

- **Compatibility available:** [date/time UTC]
- **Provider v2 testing window:** [date range]
- **Provider v2 production switch:** [date/time UTC]
- **Legacy v1 acceptance disabled:** [date/time UTC]
- **Final v1 code removal:** [date/time UTC]

HMSI will temporarily accept the legacy v1 raw-body signature during the compatibility window. New integrations should use v2 immediately. Existing providers must complete migration before the v1 disablement date.

### Required provider confirmation

Please reply with the following information by **[confirmation deadline, UTC]**:

- Provider name:
- Technical owner:
- Test environment verified: Yes / No
- Production switch date and time in UTC:
- v2 event ID format:
- Retry policy confirmed to reuse event IDs: Yes / No
- Maximum payload size enforced: Yes / No
- UTC clock synchronization confirmed: Yes / No
- Monitoring contact:
- Rollback contact:

If you need a coordinated test window, contact **[HMSI technical contact]**.

Regards,

**[Sender name]**  
**[Role]**  
Help Meet Shine Initiative (HMSI)  
[Official technical contact]  
[Support hours or escalation route]

---

## 2. Internal HMSI migration checklist

### Contract and ownership

- [ ] Confirm the provider, integration owner, technical contact, and escalation contact.
- [ ] Confirm the production endpoint and provider test endpoint, if separate.
- [ ] Confirm the existing shared secret is available through the approved secret-management process.
- [ ] Do not include secrets, raw signatures, or full event IDs in email, tickets, or logs.
- [ ] Confirm the provider has received the v2 signing specification.
- [ ] Confirm the provider understands that the exact raw body must be signed.

### HMSI receiver readiness

- [x] Enforce the 100,000-byte streaming body limit before JSON parsing.
- [x] Validate v2 timestamps using a five-minute clock-skew window.
- [x] Require the v2 signature version, timestamp, and event ID together.
- [x] Verify v2 HMAC over `timestamp.event_id.exact_raw_body`.
- [x] Preserve legacy v1 support during the compatibility window.
- [x] Use event ID as the namespaced idempotency fallback when no provider message ID exists.
- [ ] Configure `INBOX_EMAIL_WEBHOOK_ACCEPT_V1=true` in the compatibility release environment.
- [ ] Confirm server time synchronization and UTC handling.
- [ ] Confirm no raw bodies, secrets, signatures, email addresses, or full event IDs are written to logs.

### Observability

- [ ] Add or confirm aggregate counters for:
  - [ ] `v2_accepted`
  - [ ] `v1_accepted`
  - [ ] `invalid_signature`
  - [ ] `stale_timestamp`
  - [ ] `missing_replay_headers`
  - [ ] `payload_too_large`
  - [ ] duplicate event responses
  - [ ] delivery latency and 5xx/network failures
- [ ] Use only privacy-safe dimensions such as provider name and version.
- [ ] Use a short one-way diagnostic hash for correlation only when necessary.
- [ ] Define alert thresholds and an owner for each alert.

### Testing

- [ ] Test a valid v1 request during the compatibility window.
- [ ] Test a valid v2 request with a current timestamp.
- [ ] Test a v2 request at the accepted timestamp boundary.
- [ ] Test stale and future timestamps.
- [ ] Test a missing version, timestamp, or event ID.
- [ ] Test an unsupported signature version.
- [ ] Test a signature calculated over the wrong body bytes.
- [ ] Test a 100,000-byte UTF-8 payload.
- [ ] Test a 100,001-byte payload and confirm HTTP `413`.
- [ ] Retry the same v2 event with the same event ID and confirm HTTP `200` with duplicate handling.
- [ ] Send the same body with a new event ID and confirm the expected new-event behavior.
- [ ] Test temporary provider/network failure and confirm retries reuse the event ID.
- [ ] Confirm malformed requests do not create inbox records.

### Compatibility release

- [ ] Deploy the receiver with v1 and v2 verification enabled.
- [ ] Confirm the 100 KB limit applies to both v1 and v2.
- [ ] Confirm the existing secret has not changed.
- [ ] Run synthetic v1 and v2 tests against the preview or isolated staging environment.
- [ ] Confirm health checks and protected inbox operations remain available.
- [ ] Confirm v1 and v2 metrics are visible before changing the provider.

### Provider migration

- [ ] Provider has deployed v2 signing to its test environment.
- [ ] HMSI has verified a successful v2 synthetic delivery.
- [ ] Provider has confirmed UTC clock synchronization.
- [ ] Provider has confirmed payload-size enforcement.
- [ ] Provider has confirmed stable event IDs across retries.
- [ ] Provider has confirmed exponential backoff for transient failures.
- [ ] Provider has switched production traffic to v2.
- [ ] HMSI has observed successful v2 traffic for the agreed period.
- [ ] HMSI has investigated any v1 traffic, signature failures, stale timestamps, or 413 responses.

### Disablement and cleanup

- [ ] Confirm no legitimate provider traffic still uses v1.
- [ ] Record the final v1 traffic observation window.
- [ ] Set `INBOX_EMAIL_WEBHOOK_ACCEPT_V1=false` through the approved environment configuration workflow.
- [ ] Deploy the v1-disablement change.
- [ ] Confirm v2 traffic remains healthy after disablement.
- [ ] Keep the compatibility rollback procedure available for the agreed rollback window.
- [ ] Remove v1 verification code and legacy documentation in a separate reviewed change.
- [ ] Retain migration evidence and provider confirmation according to HMSI retention policy.

### Rollback checklist

- [ ] Identify whether the failure is provider signing, timestamp drift, secret mismatch, payload mutation, or HMSI availability.
- [ ] Keep the 100 KB limit enabled during rollback.
- [ ] If necessary, re-enable `INBOX_EMAIL_WEBHOOK_ACCEPT_V1=true`.
- [ ] Keep the provider retrying v2 events with their original event IDs.
- [ ] Do not rotate the shared secret during a format rollback unless a separate secret-rotation incident is declared.
- [ ] Confirm duplicate handling after recovery.
- [ ] Notify the provider when v2 traffic is healthy again.
- [ ] Record the incident, timeline, corrective action, and final migration state.

---

## 3. Release evidence to retain

- Provider notification and confirmation.
- Test payload hashes or synthetic event references, not raw personal data.
- v1/v2 acceptance metrics for the migration window.
- Timestamp rejection and payload-limit test results.
- Deployment commit and environment-change record.
- V1 disablement approval and timestamp.
- Rollback readiness confirmation.
- Final provider owner sign-off.
