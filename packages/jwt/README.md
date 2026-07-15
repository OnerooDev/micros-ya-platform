# @micros-ya/jwt

Asymmetric (ES256) JWT: a **signer** for the service that issues tokens (the only
holder of the private key) and a **verifier** for everyone else (validates
against the public JWKS). Built on `jose`.

```bash
pnpm add @micros-ya/jwt
```

## Signing (the auth service only)

```ts
import { JwtSigner } from '@micros-ya/jwt';

const signer = await JwtSigner.fromFile({
  privateKeyPath: process.env.JWT_PRIVATE_KEY_PATH!, // PKCS#8 or SEC1 EC key
  kid: 'auth-es256-1',
  issuer: process.env.JWT_ISSUER!,     // e.g. https://auth.example
  audience: process.env.JWT_AUDIENCE!, // e.g. my-api
  accessTtl: 900,                      // seconds
});

const accessToken = await signer.signAccess({ sub: userId, roles: ['user'] });

// Serve this at GET /.well-known/jwks.json so verifiers can fetch the public key:
const jwks = signer.jwks(); // { keys: [ { kty, crv, x, y, alg, use, kid } ] }
```

The private key never leaves this service; `jwks()` returns only public fields.
Generate a keypair: `openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256`.

## Verifying (gateway + every service)

```ts
import { JwtVerifier, type AccessClaims } from '@micros-ya/jwt';

// Recommended: fetch + cache the JWKS from the auth service.
const verifier = JwtVerifier.remote({
  jwksUrl: process.env.JWKS_URL!,      // http://auth:50050/.well-known/jwks.json
  issuer: process.env.JWT_ISSUER!,
  audience: process.env.JWT_AUDIENCE!,
});

const claims: AccessClaims = await verifier.verify(bearerToken); // throws if invalid
// claims.sub  -> user id
// claims.roles -> string[]
```

`JwtVerifier.local({ jwks, issuer, audience })` verifies against an in-memory
JWKS (handy for tests / air-gapped setups).

Verification checks signature, `issuer`, `audience`, and expiry, and only allows
`ES256`. `AccessClaims` extends jose's `JWTPayload` with `sub: string` and
`roles: string[]`.

## Env (reference)

| Var | Used by | Meaning |
|-----|---------|---------|
| `JWT_PRIVATE_KEY_PATH` | signer | path to the EC private key |
| `JWT_ISSUER` / `JWT_AUDIENCE` | both | must match on sign + verify |
| `JWKS_URL` | verifier (remote) | where to fetch the public JWKS |
