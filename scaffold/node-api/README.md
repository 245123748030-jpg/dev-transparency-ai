# Lucid — Node.js API service (scaffold)

Express service: REST API, GitHub OAuth, and GitHub webhook ingestion.

The three security primitives are implemented, not stubbed:

| File | Control |
| --- | --- |
| `src/security/hmac.ts` | HMAC-SHA256 GitHub webhook signature verification |
| `src/security/jwt.ts` | RS256-signed JWTs for session tokens |
| `src/security/crypto.ts` | AES-256-GCM encryption for GitHub tokens at rest |

Wire-up notes:

- `src/routes/webhooks.ts` — verify `X-Hub-Signature-256`, dedup by
  `X-GitHub-Delivery`, enqueue an ingestion job (Redis/BullMQ).
- `src/routes/auth.ts` — GitHub OAuth callback: exchange code, encrypt the
  token with `crypto.ts`, issue a JWT with `jwt.ts`.
- `src/server.ts` — bootstrap; mount routes behind the Kong/Nginx gateway
  (`infra/`).

Env vars (never committed):

```env
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
GITHUB_WEBHOOK_SECRET=...          # HMAC key
JWT_PRIVATE_KEY=...                # PEM, RS256
JWT_PUBLIC_KEY=...                 # PEM
SECRETS_MASTER_KEY=...             # 32 bytes base64, AES-256-GCM
DATABASE_URL=...
REDIS_URL=...
```

Run:

```bash
bun install
bun run dev
```
