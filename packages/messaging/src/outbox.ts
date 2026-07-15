import { NatsBus } from './nats';
import type { EventEnvelope } from './events';
import type { Logger } from '@micros-ya/telemetry';

/**
 * Transactional Outbox pattern.
 *
 * Services write domain changes AND the event row in the SAME database
 * transaction (see each service's schema for the `outbox` table). This relay
 * polls unsent rows and publishes them to NATS, then marks them sent. Because
 * the write is transactional and NATS dedups on the event id, we get
 * at-least-once delivery with no lost or phantom events.
 */
export interface OutboxRow {
  id: string;
  subject: string;
  correlationId: string;
  payload: unknown;
  occurredAt: Date;
}

export interface OutboxStore {
  fetchUnsent(limit: number): Promise<OutboxRow[]>;
  markSent(ids: string[]): Promise<void>;
}

export class OutboxRelay {
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly store: OutboxStore,
    private readonly bus: NatsBus,
    private readonly log: Logger,
    private readonly intervalMs = 1000,
    private readonly batch = 100,
  ) {}

  start(): void {
    const tick = async () => {
      try {
        const rows = await this.store.fetchUnsent(this.batch);
        if (rows.length === 0) return;
        for (const row of rows) {
          const evt: EventEnvelope<unknown> = {
            id: row.id,
            subject: row.subject,
            correlationId: row.correlationId,
            occurredAt: row.occurredAt.toISOString(),
            data: row.payload,
          };
          await this.bus.publish(evt);
        }
        await this.store.markSent(rows.map((r) => r.id));
        this.log.debug({ count: rows.length }, 'outbox relayed');
      } catch (err) {
        this.log.error({ err }, 'outbox relay failed; will retry');
      }
    };
    this.timer = setInterval(tick, this.intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
