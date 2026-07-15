import {
  credentials,
  ServerCredentials,
  type ChannelCredentials,
} from '@grpc/grpc-js';
import { readFileSync } from 'fs';

/**
 * TLS material. Provide either file paths (`caPath`/`certPath`/`keyPath`) or the
 * PEM bytes directly (`ca`/`cert`/`key`). Config is passed in by the caller —
 * this library never reads process.env.
 */
export interface TlsConfig {
  caPath?: string;
  certPath?: string;
  keyPath?: string;
  ca?: Buffer | string;
  cert?: Buffer | string;
  key?: Buffer | string;
}

function resolve(tls: TlsConfig): { ca: Buffer | string; cert: Buffer | string; key: Buffer | string } {
  const ca = tls.ca ?? (tls.caPath ? readFileSync(tls.caPath) : undefined);
  const cert = tls.cert ?? (tls.certPath ? readFileSync(tls.certPath) : undefined);
  const key = tls.key ?? (tls.keyPath ? readFileSync(tls.keyPath) : undefined);
  if (!ca || !cert || !key) {
    throw new Error(
      'mTLS misconfigured: provide ca/cert/key (or caPath/certPath/keyPath)',
    );
  }
  return { ca, cert, key };
}

/**
 * Server-side credentials that REQUIRE and VERIFY a client certificate
 * (mutual TLS). A caller without a cert signed by our CA is rejected at the
 * transport layer, before any application code runs.
 */
export function createServerCredentials(tls: TlsConfig): ServerCredentials {
  const { ca, cert, key } = resolve(tls);
  return ServerCredentials.createSsl(
    Buffer.isBuffer(ca) ? ca : Buffer.from(ca),
    [
      {
        private_key: Buffer.isBuffer(key) ? key : Buffer.from(key),
        cert_chain: Buffer.isBuffer(cert) ? cert : Buffer.from(cert),
      },
    ],
    /* checkClientCertificate */ true,
  );
}

/**
 * Client-side credentials that present our cert and validate the server cert
 * against our CA. Both ends prove identity to each other.
 */
export function createClientCredentials(tls: TlsConfig): ChannelCredentials {
  const { ca, cert, key } = resolve(tls);
  return credentials.createSsl(
    Buffer.isBuffer(ca) ? ca : Buffer.from(ca),
    Buffer.isBuffer(key) ? key : Buffer.from(key),
    Buffer.isBuffer(cert) ? cert : Buffer.from(cert),
  );
}
