/**
 * Transport-generic eventing primitives shared by all services.
 *
 * Event PAYLOADS and their subjects live in the producing service's client SDK
 * (`@micros/<svc>-client`) — the producer owns and versions its event contract,
 * exactly like its gRPC API. Here we keep only the envelope + stream config that
 * the shared `NatsBus` needs.
 *
 * A durable stream `MICROS_EVENTS` captures `micros.>`. Every event carries an
 * `id` (used as the JetStream dedup key) and a `correlationId` for tracing.
 */
export const STREAM_NAME = 'MICROS_EVENTS';
export const STREAM_SUBJECTS = 'micros.>';

export interface EventEnvelope<T> {
  id: string; // unique event id => JetStream Nats-Msg-Id (dedup)
  subject: string; // owner-defined, e.g. AUTH_EVENTS.UserRegistered
  correlationId: string;
  occurredAt: string; // ISO-8601
  data: T;
}
