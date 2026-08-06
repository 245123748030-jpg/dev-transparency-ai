/**
 * Session tokens: RS256-signed JWTs. The API holds the private key; clients
 * (and other services) verify with the public key. Using RS256 (asymmetric)
 * means the ML service and gateway can validate tokens without sharing the
 * signing key, and the key can be rotated independently.
 */

import jwt from "jsonwebtoken";

export type SessionClaims = {
  sub: string; // user id
  email?: string;
  scopes?: string[];
};

const ALGORITHM = "RS256";

export function signSession(
  claims: SessionClaims,
  privateKeyPem: string,
  opts: { expiresIn?: string; issuer: string; audience: string } = {
    expiresIn: "7d",
    issuer: "dev-transparency-ai",
    audience: "dev-transparency-ai-api",
  },
): string {
  return jwt.sign(claims, privateKeyPem, {
    algorithm: ALGORITHM,
    expiresIn: opts.expiresIn,
    issuer: opts.issuer,
    audience: opts.audience,
  });
}

export function verifySession(
  token: string,
  publicKeyPem: string,
  opts: { issuer: string; audience: string } = {
    issuer: "dev-transparency-ai",
    audience: "dev-transparency-ai-api",
  },
): SessionClaims {
  const payload = jwt.verify(token, publicKeyPem, {
    algorithms: [ALGORITHM], // pin the algorithm — never accept "none" or HS*
    issuer: opts.issuer,
    audience: opts.audience,
  });
  if (typeof payload === "string" || !payload.sub) {
    throw new Error("invalid token payload");
  }
  return { sub: payload.sub, email: payload.email, scopes: payload.scopes };
}
