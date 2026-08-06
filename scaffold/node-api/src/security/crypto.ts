/**
 * Secrets at rest: AES-256-GCM. Used for GitHub OAuth tokens before they
 * touch the database.
 *
 * Storage format: base64( version || iv(12) || authTag(16) || ciphertext )
 * The `version` byte indexes into a key ring so keys can be rotated without
 * a data migration — decrypt with the old version, re-encrypt with the new,
 * and bump `token_key_version` in the DB.
 */

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type CipherKey,
} from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;

export function encryptSecret(plaintext: string, key: CipherKey, version = 1): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from([version]), iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(
  payload: string,
  keyRing: Record<number, CipherKey>,
): string {
  const raw = Buffer.from(payload, "base64");
  const version = raw[0];
  const key = keyRing[version];
  if (!key) throw new Error(`unknown key version: ${version}`);
  const iv = raw.subarray(1, 1 + IV_LEN);
  const tag = raw.subarray(1 + IV_LEN, 1 + IV_LEN + TAG_LEN);
  const ciphertext = raw.subarray(1 + IV_LEN + TAG_LEN);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
