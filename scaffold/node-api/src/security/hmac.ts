/**
 * GitHub webhook authenticity: HMAC-SHA256 over the raw request body, using
 * the shared webhook secret. Never trust the payload until this passes.
 *
 * Usage in the webhook route:
 *   const raw = await readRawBody(req);
 *   if (!verifyWebhookSignature(raw, req.headers["x-hub-signature-256"], secret)) {
 *     return res.status(401).end();
 *   }
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader) return false;
  const expected = `sha256=${createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex")}`;

  // Constant-time comparison; length differences are rejected safely.
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
