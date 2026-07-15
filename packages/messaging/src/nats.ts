import {
  connect,
  JSONCodec,
  type NatsConnection,
  type JetStreamClient,
  type JetStreamManager,
  RetentionPolicy,
  AckPolicy,
  DeliverPolicy,
} from 'nats';
import { STREAM_NAME, STREAM_SUBJECTS, type EventEnvelope } from './events';
import { CORRELATION_HEADER } from '@micros-ya/telemetry';
import { headers as natsHeaders } from 'nats';

const codec = JSONCodec();

export class NatsBus {
  private constructor(
    private readonly nc: NatsConnection,
    private readonly js: JetStreamClient,
    private readonly jsm: JetStreamManager,
  ) {}

  static async connect(url: string): Promise<NatsBus> {
    const nc = await connect({ servers: url, name: 'micros', maxReconnectAttempts: -1 });
    const jsm = await nc.jetstreamManager();
    // Idempotently ensure the stream exists with 2-minute dedup window.
    await jsm.streams
      .add({
        name: STREAM_NAME,
        subjects: [STREAM_SUBJECTS],
        retention: RetentionPolicy.Limits,
        duplicate_window: 2 * 60 * 1_000_000_000, // ns
      })
      .catch(async () => {
        await jsm.streams.update(STREAM_NAME, { subjects: [STREAM_SUBJECTS] } as never);
      });
    return new NatsBus(nc, nc.jetstream(), jsm);
  }

  /**
   * Publishes with the event id as `Nats-Msg-Id`, so JetStream drops duplicates
   * within the stream's dedup window — the producer half of exactly-once-ish.
   */
  async publish<T>(evt: EventEnvelope<T>): Promise<void> {
    const h = natsHeaders();
    h.set('Nats-Msg-Id', evt.id);
    h.set(CORRELATION_HEADER, evt.correlationId);
    await this.js.publish(evt.subject, codec.encode(evt), { headers: h });
  }

  /**
   * Durable pull-free push consumer. The handler MUST be idempotent (see Inbox):
   * we ack only after the handler succeeds, so failures are redelivered.
   */
  async subscribe<T>(
    durable: string,
    subject: string,
    handler: (evt: EventEnvelope<T>) => Promise<void>,
  ): Promise<void> {
    await this.jsm.consumers
      .add(STREAM_NAME, {
        durable_name: durable,
        ack_policy: AckPolicy.Explicit,
        deliver_policy: DeliverPolicy.All,
        filter_subject: subject,
        max_deliver: 8,
        ack_wait: 30 * 1_000_000_000,
      })
      .catch(() => undefined);

    const consumer = await this.js.consumers.get(STREAM_NAME, durable);
    const messages = await consumer.consume();
    (async () => {
      for await (const m of messages) {
        try {
          const evt = codec.decode(m.data) as EventEnvelope<T>;
          await handler(evt);
          m.ack();
        } catch {
          m.nak(1000); // redeliver after 1s
        }
      }
    })().catch(() => undefined);
  }

  async drain(): Promise<void> {
    await this.nc.drain();
  }
}
