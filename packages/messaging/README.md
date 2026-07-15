# @micros-ya/messaging

NATS JetStream bus plus the transactional **outbox**/**inbox** primitives for
reliable, effectively-once event delivery between services.

```bash
pnpm add @micros-ya/messaging
```

Depends on `@micros-ya/telemetry` (correlation id on messages + relay logging).

## The bus

```ts
import { NatsBus, type EventEnvelope } from '@micros-ya/messaging';

const bus = await NatsBus.connect(process.env.NATS_URL!); // ensures the stream exists

// publish (id becomes the JetStream dedup key)
await bus.publish<{ userId: string }>({
  id: crypto.randomUUID(),
  subject: 'app.users.registered',
  correlationId: getCorrelationId(),
  occurredAt: new Date().toISOString(),
  data: { userId },
});

// durable consumer — handler MUST be idempotent (see Inbox). ack on success.
await bus.subscribe<{ userId: string }>(
  'users-on-registered',           // durable name
  'app.users.registered',          // subject filter
  async (evt) => { await createProfile(evt.data.userId); },
);

await bus.drain(); // on shutdown
```

`EventEnvelope<T>` = `{ id, subject, correlationId, occurredAt, data }`. A durable
stream `MICROS_EVENTS` captures `micros.>` by default (`STREAM_NAME`,
`STREAM_SUBJECTS` are exported) — use subjects under that prefix, or adapt.

## Outbox (reliable publish)

Write the domain change and an `outbox` row in the **same DB transaction**, then
let a relay drain it to NATS. Implement `OutboxStore` over your DB and run the
relay:

```ts
import { OutboxRelay, type OutboxStore, type OutboxRow } from '@micros-ya/messaging';
import { createLogger } from '@micros-ya/telemetry';

class MyOutboxStore implements OutboxStore {
  fetchUnsent(limit: number): Promise<OutboxRow[]> { /* SELECT ... WHERE sent=false */ }
  markSent(ids: string[]): Promise<void>          { /* UPDATE ... SET sent=true   */ }
}

const relay = new OutboxRelay(new MyOutboxStore(), bus, createLogger('svc'));
relay.start();   // polls every 1s (configurable), publishes, marks sent
// relay.stop() on shutdown
```

`OutboxRow` = `{ id, subject, correlationId, payload, occurredAt }`. Constructor:
`new OutboxRelay(store, bus, logger, intervalMs = 1000, batch = 100)`.

## Inbox (idempotent consume)

Record processed event ids in an `inbox` table inside the same transaction as the
side effect, so redeliveries are skipped:

```ts
import type { InboxStore } from '@micros-ya/messaging';

class MyInboxStore implements InboxStore {
  // insert eventId + run work() in ONE tx; return false if duplicate.
  once(eventId: string, work: () => Promise<void>): Promise<boolean> { /* ... */ }
}

await bus.subscribe('durable', 'subject', async (evt) => {
  await inbox.once(evt.id, async () => { await applySideEffect(evt.data); });
});
```

`makeIdempotencyKey(namespace, key)` is exported for non-messaging idempotency
(e.g. HTTP `Idempotency-Key`).

## Saga (choreography)

Chain steps via events: service A commits + emits; service B consumes and emits
its own; compensating events undo on failure. Outbox guarantees the emit, inbox
guarantees single application — together they make the chain reliable.

## Config

No env access inside the library — you pass the NATS URL to `NatsBus.connect(url)`
(e.g. your app reads `NATS_URL` and forwards it).
