# Lucid — infrastructure (scaffold)

Local dev + deployment reference.

- `docker-compose.yml` — Postgres, Redis, API, ML service, and optional
  local gateway. The web app runs in its own deployment (this repository's
  platform) and calls the API through the gateway.
- `kong/` — API gateway (Kong) config: rate limiting, JWT verification at
  the edge, route splitting between the Node API and the ML service.
- `nginx/` — alternative single-node gateway (TLS termination + reverse
  proxy + static assets) when a full API gateway is overkill.

Gateway responsibilities (either one):

1. Terminate TLS.
2. Verify session JWTs at the edge (public key only — RS256).
3. Rate-limit `/infer/*` and `/agents/run` (costly ML + LLM endpoints).
4. Route: `/api/*` → Node API, `/ml/*` → FastAPI (internal network only).

Secrets come from the environment (see scaffold/node-api/README.md); never
commit `.env` files.
