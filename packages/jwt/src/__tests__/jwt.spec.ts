import { describe, it, expect, beforeAll } from 'vitest';
import { writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generateKeyPair, exportPKCS8 } from 'jose';
import { JwtSigner, JwtVerifier } from '../jwt';

describe('JWT sign/verify (ES256, JWKS)', () => {
  let signer: JwtSigner;

  beforeAll(async () => {
    const { privateKey } = await generateKeyPair('ES256');
    const pem = await exportPKCS8(privateKey);
    const dir = mkdtempSync(join(tmpdir(), 'jwt-'));
    const path = join(dir, 'private.pem');
    writeFileSync(path, pem);

    signer = await JwtSigner.fromFile({
      privateKeyPath: path,
      kid: 'test-1',
      issuer: 'https://auth.test',
      audience: 'test-api',
      accessTtl: 60,
    });
  });

  it('produces a token that verifies against its own JWKS', async () => {
    const token = await signer.signAccess({ sub: 'user-123', roles: ['user'] });
    const verifier = JwtVerifier.local({
      jwks: signer.jwks(),
      issuer: 'https://auth.test',
      audience: 'test-api',
    });
    const claims = await verifier.verify(token);
    expect(claims.sub).toBe('user-123');
    expect(claims.roles).toContain('user');
  });

  it('jwks never exposes private key material', () => {
    const jwks = signer.jwks();
    expect(jwks.keys[0]).not.toHaveProperty('d'); // EC private scalar
    expect(jwks.keys[0].use).toBe('sig');
  });

  it('rejects a token with the wrong audience', async () => {
    const token = await signer.signAccess({ sub: 'u', roles: [] });
    const verifier = JwtVerifier.local({
      jwks: signer.jwks(),
      issuer: 'https://auth.test',
      audience: 'WRONG',
    });
    await expect(verifier.verify(token)).rejects.toThrow();
  });
});
