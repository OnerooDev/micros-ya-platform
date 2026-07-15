/**
 * Inbox / idempotent-consumer pattern.
 *
 * The consumer half of reliable messaging. Before processing an event, the
 * handler records the event id in a per-service `inbox` table inside the same
 * transaction that applies the side effect. If the id already exists, the event
 * is a duplicate redelivery and is skipped. This makes handlers safe to run
 * more than once (NATS is at-least-once).
 */
export interface InboxStore {
  /**
   * Runs `work` exactly once for a given eventId. Returns true if the work ran,
   * false if it was a duplicate. Implementations MUST perform the dedup insert
   * and the side effect in one DB transaction.
   */
  once(eventId: string, work: () => Promise<void>): Promise<boolean>;
}

/** Generic idempotency guard usable outside messaging (e.g. HTTP idempotency keys). */
export function makeIdempotencyKey(namespace: string, key: string): string {
  return `${namespace}:${key}`;
}
