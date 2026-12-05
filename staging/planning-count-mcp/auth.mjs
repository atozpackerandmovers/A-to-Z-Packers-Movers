import {createRemoteJWKSet, jwtVerify} from 'jose';
import {SCOPE} from './core.mjs';
export function authorizeClaims(payload, subjects) {
  if (!subjects.includes(payload.sub) || typeof payload.exp !== 'number' || typeof payload.iat !== 'number' || typeof payload.scope !== 'string' || !payload.scope.split(' ').includes(SCOPE)) throw new Error('Forbidden');
}
export async function verifySignedToken(token, key, {issuer, audience, subjects}) {
  const {payload} = await jwtVerify(token, key, {issuer, audience, algorithms: ['RS256', 'ES256'], requiredClaims: ['sub', 'exp', 'iat'], maxTokenAge: '1h'});
  authorizeClaims(payload, subjects);
}
export function createVerifier({issuer, audience, subjects}) {
  if (new URL(issuer).protocol !== 'https:' || new URL(audience).protocol !== 'https:' || !subjects.length || subjects.some(s => !s.trim() || s === '*')) throw new Error('OAuth configuration required');
  // OIDC discovery must be configured by the operator, never from token claims.
  return async function build(jwksUrl) {
    if (new URL(jwksUrl).protocol !== 'https:' || new URL(jwksUrl).origin !== new URL(issuer).origin) throw new Error('Trusted issuer JWKS required');
    const jwks = createRemoteJWKSet(new URL(jwksUrl));
    return async token => {
      await verifySignedToken(token, jwks, {issuer, audience, subjects});
    };
  };
}
