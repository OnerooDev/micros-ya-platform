import { randomUUID } from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';

/**
 * Correlation-id propagation. The gateway generates an id per request and
 * forwards it in gRPC metadata / NATS headers as `x-correlation-id`, so a
 * single logical operation can be traced across all services.
 */
export const CORRELATION_HEADER = 'x-correlation-id';

const als = new AsyncLocalStorage<{ correlationId: string }>();

export function runWithCorrelation<T>(correlationId: string, fn: () => T): T {
  return als.run({ correlationId }, fn);
}

export function getCorrelationId(): string {
  return als.getStore()?.correlationId ?? 'unknown';
}

export function newCorrelationId(): string {
  return randomUUID();
}
