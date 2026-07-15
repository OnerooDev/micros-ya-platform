# @micros-ya/mtls

Mutual-TLS gRPC credentials built from env-configured CA/cert/key. Both ends
present a certificate and verify the other against a shared CA, so a caller
without a CA-signed cert is rejected at the transport layer.

```bash
pnpm add @micros-ya/mtls @grpc/grpc-js
```

## API

The library takes TLS material **as an argument** — it never reads process.env.
Pass file paths, or the PEM bytes directly.

```ts
import { createServerCredentials, createClientCredentials } from '@micros-ya/mtls';

const tls = {
  caPath: process.env.TLS_CA_PATH!,     // your app resolves config; the lib doesn't
  certPath: process.env.TLS_CERT_PATH!,
  keyPath: process.env.TLS_KEY_PATH!,
};

// gRPC SERVER — requires + verifies the client cert.
const serverCreds = createServerCredentials(tls);
// NestJS: { transport: Transport.GRPC, options: { credentials: serverCreds, ... } }
// grpc-js: server.bindAsync(addr, serverCreds, cb)

// gRPC CLIENT — presents our cert, validates the server cert.
const clientCreds = createClientCredentials(tls);
// new MyServiceClient(addr, clientCreds)
// or pass to @micros-ya/rpc's createGrpcClient({ credentials: clientCreds, ... })

// Or provide PEM bytes directly (e.g. from a secret manager):
createServerCredentials({ ca, cert, key }); // Buffer | string
```

`TlsConfig` accepts either `{ caPath, certPath, keyPath }` (files, read for you)
or `{ ca, cert, key }` (PEM `Buffer`/`string`). It throws if ca/cert/key can't be
resolved. The cert's SANs must include the service's DNS name.

## Generating dev certs

For local development, a CA + per-service certs (SAN = service name) is enough.
Each service gets `TLS_CERT_PATH`/`TLS_KEY_PATH` for its own cert and a shared
`TLS_CA_PATH`. In production use cert-manager / Vault / SPIFFE for rotation.
