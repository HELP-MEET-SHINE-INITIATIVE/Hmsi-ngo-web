import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'HMSI API Integration Docs',
  description: 'Integration guide for organizations sending messages to Help Meet Shine Initiative through the HMSI communication gateway.',
  alternates: { canonical: 'https://www.hmsi.org.ng/developers' },
};

const emailSigningExample = `expected = hmac_sha256_hex(
  INBOX_EMAIL_WEBHOOK_SECRET,
  timestamp + "." + event_id + "." + exact_raw_request_body
)
constant_time_compare(expected, request.headers["X-HMSI-Email-Signature"])`;

export default function DevelopersPage() {
  return (
    <main className="min-h-screen bg-[#f6f4ef] px-6 py-16 text-[#17221e]">
      <article className="mx-auto max-w-4xl">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#b56b3b]">Developer documentation</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">HMSI communication gateway</h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-[#66716a]">
          Organizations can send structured messages to Help Meet Shine Initiative through the public REST endpoint. Verified partners receive priority routing and can receive signed callback replies.
        </p>
        <section className="mt-10 space-y-8">
          <div>
            <h2 className="text-2xl font-black">Send a message</h2>
            <p className="mt-2 text-sm leading-7 text-[#66716a]">
              POST JSON to <code className="rounded bg-white px-2 py-1">https://www.hmsi.org.ng/api/v1/inbox/ingest</code>. A registered partner should send <code>Authorization: Bearer HMSI_API_KEY</code>. External senders may omit authorization but are rate-limited and labelled unverified.
            </p>
            <pre className="mt-4 overflow-x-auto rounded-2xl bg-[#17221e] p-5 text-sm leading-6 text-white"><code>{`curl -X POST https://www.hmsi.org.ng/api/v1/inbox/ingest \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer HMSI_API_KEY' \\
  -d '{
    "channel_type": "open_webhook",
    "sender_name": "Partner operations",
    "sender_identifier": "partner.example.org",
    "subject": "Community coordination",
    "message": "Please contact our operations team.",
    "reply_destination": {"callback_url": "https://partner.example.org/hmsi/callback"}
  }'`}</code></pre>
          </div>
          <div>
            <h2 className="text-2xl font-black">Inbound email webhooks</h2>
            <p className="mt-2 text-sm leading-7 text-[#66716a]">
              Send the exact JSON request body to <code>/api/v1/inbox/webhooks/email</code>. During migration, HMSI accepts legacy v1 signatures and versioned v2 signatures. New integrations should use v2.
            </p>
            <pre className="mt-4 overflow-x-auto rounded-2xl bg-[#17221e] p-5 text-sm leading-6 text-white"><code>{`POST /api/v1/inbox/webhooks/email
Content-Type: application/json
X-HMSI-Email-Signature-Version: 2
X-HMSI-Email-Timestamp: 1796208300
X-HMSI-Email-Event-ID: provider-event-123
X-HMSI-Email-Signature: <lowercase-hex-hmac>`}</code></pre>
            <p className="mt-3 text-sm leading-7 text-[#66716a]">
              The v2 signature is HMAC-SHA256 over <code>timestamp.event_id.exact_raw_body</code>, using the server-only <code>INBOX_EMAIL_WEBHOOK_SECRET</code>. Timestamps must be within five minutes of HMSI server time. Reuse the same event ID when retrying the same provider delivery; this makes retries idempotent.
            </p>
            <pre className="mt-4 overflow-x-auto rounded-2xl bg-[#17221e] p-5 text-sm leading-6 text-white"><code>{emailSigningExample}</code></pre>
          </div>
          <div>
            <h2 className="text-2xl font-black">Signed callback verification</h2>
            <p className="mt-2 text-sm leading-7 text-[#66716a]">
              For open-webhook replies, HMSI sends HTTPS JSON with <code>X-HMSI-Signature</code>. Compute the lowercase hexadecimal HMAC-SHA256 digest of the exact raw request body using the webhook secret issued in the admin workspace, then compare it in constant time before accepting the reply.
            </p>
            <pre className="mt-4 overflow-x-auto rounded-2xl bg-[#17221e] p-5 text-sm leading-6 text-white"><code>{`expected = hmac_sha256_hex(webhook_secret, raw_request_body)
constant_time_compare(expected, request.headers["X-HMSI-Signature"])`}</code></pre>
          </div>
          <div>
            <h2 className="text-2xl font-black">Limits and responses</h2>
            <p className="mt-2 text-sm leading-7 text-[#66716a]">
              Email webhook bodies are capped at 100 KB measured as UTF-8 bytes. A successful new message returns <code>201</code>; an idempotent retry returns <code>200</code>. Invalid JSON or replay headers return <code>400</code>, invalid signatures return <code>401</code>, and oversized bodies return <code>413</code>. Do not send passwords, payment details, safeguarding case files, or unnecessary personal information.
            </p>
          </div>
          <div className="rounded-2xl border border-[#e1ad45]/50 bg-[#fff8e8] p-5 text-sm leading-7 text-[#7a5b16]">
            <strong>Provider status:</strong> WhatsApp Business Cloud, Telegram Bot API, and Meta Graph adapters are intentionally configuration-aware stubs until HMSI supplies and approves provider credentials and webhook verification settings.
          </div>
        </section>
      </article>
    </main>
  );
}
