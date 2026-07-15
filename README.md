# micros-ya-platform

Reusable building blocks for TypeScript microservices, split into small,
single-purpose packages so each service installs only what it uses. Framework-
agnostic (works with NestJS, Express, plain Node).

> Companion package: [`@micros-ya/rpc`](https://github.com/oneroodev/micros-ya-rpc)
> — a generic typed gRPC client factory that pairs with `@micros-ya/mtls`.

## Packages

| Package | What it gives you | Runtime deps |
|---------|-------------------|--------------|
| [`@micros-ya/telemetry`](packages/telemetry) | pino logger + correlation-id propagation (AsyncLocalStorage) | `pino` |
| [`@micros-ya/mtls`](packages/mtls) | mutual-TLS gRPC credentials (server + client) from env-configured CA/cert/key | `@grpc/grpc-js` |
| [`@micros-ya/errors`](packages/errors) | domain error type + gRPC status-code helpers | `@grpc/grpc-js` |
| [`@micros-ya/jwt`](packages/jwt) | ES256 JWT signing (`JwtSigner`) + JWKS verification (`JwtVerifier`) | `jose` |
| [`@micros-ya/messaging`](packages/messaging) | NATS JetStream bus + transactional **outbox**/**inbox** + event envelope | `nats`, `@micros-ya/telemetry` |

Install only what a service needs. An API gateway that verifies tokens and calls
services over gRPC:

```bash
pnpm add @micros-ya/telemetry @micros-ya/mtls @micros-ya/jwt @micros-ya/rpc
```

A worker that produces/consumes events:

```bash
pnpm add @micros-ya/telemetry @micros-ya/mtls @micros-ya/messaging @micros-ya/errors
```

## Registry setup

Published under the `@micros-ya` scope. Add an `.npmrc` pointing the scope at
your registry (npm / GitHub Packages / Verdaccio):

```
@micros-ya:registry=https://registry.npmjs.org
```

## How the pieces fit (typical service)

```
             ┌──────────── @micros-ya/telemetry ── logger + correlation id
 incoming ──►│
 request     ├──────────── @micros-ya/mtls ─────── secure gRPC in/out (server+client)
             ├──────────── @micros-ya/jwt ───────── verify caller's access token
   domain ──►│
   logic     ├──────────── @micros-ya/errors ───── throw typed errors -> gRPC status
             └──────────── @micros-ya/messaging ── emit events (outbox) / consume (inbox)
```

## Quickstart: a minimal secure gRPC service

```ts
import { createServerCredentials } from '@micros-ya/mtls';
import { createLogger } from '@micros-ya/telemetry';
import { Errors } from '@micros-ya/errors';

const log = createLogger('my-service');
const credentials = createServerCredentials(); // wire into your gRPC server

function getThing(id: string) {
  if (!id) throw Errors.invalidArgument('id required');
  // ...
}
```

## Configuration — passed in, never read from env

These libraries **do not read `process.env`**. Your app resolves config (from
env, a secret manager, a config service — its choice) and passes it in. This keeps
the libraries pure, testable, and reusable in any host.

- `@micros-ya/mtls`: `createServerCredentials(tls)` / `createClientCredentials(tls)`
  where `tls = { caPath, certPath, keyPath }` **or** `{ ca, cert, key }` (PEM bytes).
- `@micros-ya/telemetry`: `createLogger(service, { level })`.
- `@micros-ya/jwt`: `JwtSigner.fromFile({ privateKeyPath, kid, issuer, audience, accessTtl })`,
  `JwtVerifier.remote({ jwksUrl, issuer, audience })`.
- `@micros-ya/messaging`: `NatsBus.connect(url)`.

A typical app maps its own env to these calls, e.g.:

```ts
createServerCredentials({
  caPath: process.env.TLS_CA_PATH!,
  certPath: process.env.TLS_CERT_PATH!,
  keyPath: process.env.TLS_KEY_PATH!,
});
```

## Reliable eventing (outbox + inbox) in one glance

The producer writes the domain row **and** an `outbox` row in the same DB
transaction; a relay publishes unsent rows to NATS with the event id as the
dedup key. The consumer records processed event ids in an `inbox` table inside
the same transaction as its side effect, so at-least-once delivery becomes
effectively once. Full recipe in [`@micros-ya/messaging`](packages/messaging).

## Versioning & release

Each package is versioned independently (SemVer). Tag `<pkg>-vX.Y.Z`
(e.g. `messaging-v0.2.0`) to publish that package via CI. Breaking changes to JWT
claims, mTLS behavior, or the event envelope are major bumps.

## Local development

```bash
pnpm install
pnpm build       # builds all packages in dependency order
pnpm test
pnpm typecheck
```

MIT licensed.
