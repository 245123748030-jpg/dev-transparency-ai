# Lucid — production scaffolding

Reference scaffolding for the full Dev Transparency AI platform. These are
the target-shape pieces that live outside the current working web app
(React + Convex, in `src/`). They are stubs and contracts — none of them
are wired to credentials or real data yet, per the v1 scope.

| Directory | Contents | Status |
| --- | --- | --- |
| `langgraph/` | LangGraph supervisor orchestrator + 7 specialist agents with input/output contracts and Postgres-backed memory placeholders | scaffold |
| `postgres/` | Full PostgreSQL schema (users → repositories → model outputs → agent memory) + Redis placement notes | scaffold |
| `node-api/` | Express service with implemented security primitives (webhook HMAC, JWT RS256, AES-256-GCM) | scaffold |
| `python-ml/` | FastAPI service with model plug points (XGBoost, Prophet+LSTM, Isolation Forest), MLflow/S3 registry client, eval utilities | scaffold |
| `infra/` | docker-compose reference, Kong + Nginx gateway configs | scaffold |

Design rationale (monorepo, supervisor topology, LLM governance, threat
model) lives in `docs/architecture.md`.

To bring a piece to life, pick it up at its `raise NotImplementedError`
markers — each one names the exact next step.
