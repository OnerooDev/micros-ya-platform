# @micros-ya/telemetry

Structured JSON logging (pino) + correlation-id propagation via
`AsyncLocalStorage`, so one logical operation can be traced across async
boundaries and services.

```bash
pnpm add @micros-ya/telemetry
```

## Logger

```ts
import { createLogger } from '@micros-ya/telemetry';

const log = createLogger('auth');       // service name
log.info({ userId }, 'user logged in'); // pino API
log.error({ err }, 'failed');
```

`createLogger(service, options?)` returns a pino logger. The level is passed in
(`options.level`, default `info`) — the library does not read process.env; your
app supplies it, e.g. `createLogger('auth', { level: process.env.LOG_LEVEL })`.
Common secret fields (`password`, `access_token`, `refresh_token`,
`authorization`, …) are **redacted** automatically.

`Logger` type is exported for typing function params:

```ts
import type { Logger } from '@micros-ya/telemetry';
function doWork(log: Logger) { /* ... */ }
```

## Correlation id

Generate an id at the edge, run the rest of the request inside its context, and
read it anywhere downstream (log fields, outgoing gRPC/NATS metadata).

```ts
import {
  CORRELATION_HEADER,   // 'x-correlation-id'
  newCorrelationId,     // () => uuid
  runWithCorrelation,   // (id, fn) => fn()  — binds ALS context
  getCorrelationId,     // () => current id (or 'unknown')
} from '@micros-ya/telemetry';

// edge (e.g. Express middleware)
app.use((req, res, next) => {
  const id = (req.headers[CORRELATION_HEADER] as string) || newCorrelationId();
  res.setHeader(CORRELATION_HEADER, id);
  runWithCorrelation(id, () => next());
});

// anywhere deeper in the same async chain
const md = new Metadata();
md.set(CORRELATION_HEADER, getCorrelationId());
```

## Config

No env access inside the library. Pass `options.level` yourself (default `info`):

```ts
createLogger('svc', { level: process.env.LOG_LEVEL });
```
