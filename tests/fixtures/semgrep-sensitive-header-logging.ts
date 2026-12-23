// semgrep test fixture. CI runs `semgrep --test` on this file, which checks every
// annotation: the line after "ruleid" must be flagged, the line after "ok" must not.
import { getAdminEmailFromCookie } from '../../lib/adminSession';

export function unsafeLogging(request: Request, logger: { warn(...values: unknown[]): void }, metric: { labels(...values: unknown[]): { inc(): void } }) {
  // ruleid: hmsi-sensitive-header-direct-log
  console.warn(request.headers.get('Authorization'));
  // ruleid: hmsi-sensitive-header-direct-log
  console.log('session', request.headers.get('cookie'));
  // ruleid: hmsi-sensitive-header-direct-log
  logger.warn({ origin: request.headers.get('Origin') });
  // ruleid: hmsi-sensitive-header-direct-log
  console.log(String(request.headers.get('cookie')));
  // ruleid: hmsi-sensitive-header-direct-log
  logAuditEvent(request.headers.get('authorization'));
  // ruleid: hmsi-sensitive-header-object-log
  logger.warn(JSON.stringify(request.headers));
  // ruleid: hmsi-sensitive-header-object-log
  logger.warn(request.headers);
  // ruleid: hmsi-sensitive-header-object-log
  console.log('incoming', JSON.stringify(request, null, 2));
  // ruleid: hmsi-sensitive-header-object-log
  console.log(Object.fromEntries(request.headers));
  // ruleid: hmsi-sensitive-header-object-log
  console.log(Object.fromEntries(request.headers.entries()));
  // ruleid: hmsi-sensitive-header-metric-label
  metric.labels(request.headers.get('Origin')).inc();
  // ruleid: hmsi-sensitive-header-event-payload, hmsi-sensitive-header-direct-log
  recordSecurityEvent({ eventType: 'admin_origin_rejected', reasonCode: 'origin_host_mismatch', routeKey: 'admin_governance', method: 'POST', httpStatus: 403, originClass: 'different_host', origin: request.headers.get('Origin') });
  // ruleid: hmsi-sensitive-header-template-log
  console.error(`origin=${request.headers.get('Origin')}`);
}

// Reading a header is not logging it. These must stay unflagged.
export function safeReads(request: Request) {
  // ok: hmsi-sensitive-header-direct-log
  const admin = getAdminEmailFromCookie(request.headers.get('cookie'));
  // ok: hmsi-sensitive-header-object-log
  const encoded = Buffer.from(JSON.stringify({ admin })).toString('base64url');
  // ok: hmsi-sensitive-header-object-log
  console.log(JSON.stringify({ status: 'ok', encoded }));
  // ok: hmsi-sensitive-header-direct-log
  console.log(request.headers.get('content-type'));
}

function logAuditEvent(input: unknown) {
  return input;
}

function recordSecurityEvent(input: unknown) {
  return input;
}
