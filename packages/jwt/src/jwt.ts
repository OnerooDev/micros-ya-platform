import {
  SignJWT,
  jwtVerify,
  exportJWK,
  createLocalJWKSet,
  createRemoteJWKSet,
  type JWTPayload,
  type KeyLike,
} from 'jose';
import { readFileSync } from 'fs';
import { createPrivateKey } from 'crypto';

const ALG = 'ES256';

export interface AccessClaims extends JWTPayload {
  sub: string; // user id
  roles: string[];
}

/**
 * ---- Signing side (Auth service ONLY) ----
 * The private key never leaves Auth. Everyone else verifies via the public JWKS.
 */
export class JwtSigner {
  private key!: KeyLike;
  private jwk!: Record<string, unknown>;

  private constructor(
    private readonly kid: string,
    private readonly issuer: string,
    private readonly audience: string,
    private readonly accessTtl: number,
  ) {}

  static async fromFile(opts: {
    privateKeyPath: string;
    kid: string;
    issuer: string;
    audience: string;
    accessTtl: number;
  }): Promise<JwtSigner> {
    const pem = readFileSync(opts.privateKeyPath, 'utf8');
    // createPrivateKey accepts both PKCS#8 ("BEGIN PRIVATE KEY") and SEC1
    // ("BEGIN EC PRIVATE KEY") PEMs, so we don't depend on the exact openssl
    // output format. jose accepts the resulting KeyObject directly.
    const key = createPrivateKey(pem) as unknown as KeyLike;
    const signer = new JwtSigner(
      opts.kid,
      opts.issuer,
      opts.audience,
      opts.accessTtl,
    );
    signer.key = key;
    const publicJwk = await exportJWK(key);
    // exportJWK on a private key includes private fields — strip to public only.
    signer.jwk = {
      kty: publicJwk.kty,
      crv: publicJwk.crv,
      x: publicJwk.x,
      y: publicJwk.y,
      alg: ALG,
      use: 'sig',
      kid: opts.kid,
    };
    return signer;
  }

  async signAccess(claims: AccessClaims): Promise<string> {
    return new SignJWT({ roles: claims.roles })
      .setProtectedHeader({ alg: ALG, kid: this.kid })
      .setSubject(claims.sub)
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setIssuedAt()
      .setExpirationTime(`${this.accessTtl}s`)
      .setJti(cryptoRandom())
      .sign(this.key);
  }

  /** Public JWKS document served at /.well-known/jwks.json */
  jwks(): { keys: Record<string, unknown>[] } {
    return { keys: [this.jwk] };
  }
}

/**
 * ---- Verify side (Gateway + every service) ----
 * Verifies signature, issuer, audience and expiry. Two constructors:
 *  - remote(): fetches + caches JWKS from Auth (recommended for the gateway).
 *  - local():  verifies against an in-memory JWKS (for tests / air-gapped).
 */
export class JwtVerifier {
  private constructor(
    private readonly jwks: ReturnType<typeof createRemoteJWKSet>,
    private readonly issuer: string,
    private readonly audience: string,
  ) {}

  static remote(opts: {
    jwksUrl: string;
    issuer: string;
    audience: string;
  }): JwtVerifier {
    const set = createRemoteJWKSet(new URL(opts.jwksUrl), {
      cooldownDuration: 30_000,
      cacheMaxAge: 600_000,
    });
    return new JwtVerifier(set, opts.issuer, opts.audience);
  }

  static local(opts: {
    jwks: { keys: Record<string, unknown>[] };
    issuer: string;
    audience: string;
  }): JwtVerifier {
    const set = createLocalJWKSet(opts.jwks as never);
    return new JwtVerifier(set as never, opts.issuer, opts.audience);
  }

  async verify(token: string): Promise<AccessClaims> {
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: this.issuer,
      audience: this.audience,
      algorithms: [ALG],
    });
    return {
      ...payload,
      sub: payload.sub as string,
      roles: (payload.roles as string[]) ?? [],
    };
  }
}

function cryptoRandom(): string {
  return globalThis.crypto.randomUUID();
}
