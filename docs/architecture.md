# Lucid (Dev Transparency AI) — Architecture Notes

This document captures the decisions behind the production-shaped architecture
for the full Lucid platform (GitHub ingestion → ML inference → multi-agent
orchestration → plain-English output). It is a design reference: the
`scaffold/` directory beside it contains runnable-shaped stubs for the pieces
that live outside the current web app.

> Current product status — **v1** is the working web app in this repository:
> a React + Convex application that explains GitHub activity in plain English
> for a single user, seeded with a clearly-labeled sample workspace. The
> architecture below is the target shape for the full platform.

---

## 1. Repository structure — recommendation: monorepo

**Recommendation: a single monorepo** (one Git repository, `pnpm` workspaces +
`uv` for Python, `docker-compose` at the root), with the ML service kept as an
isolated workspace so its dependency graph never leaks into the API service.

Rationale:

- **Shared contracts.** The frontend, Node API, and ML service all speak about
  the same entities (repositories, commits, health scores). A monorepo makes it
  practical to keep one OpenAPI/JSON-Schema contract and generate typed clients
  for each side, so a renamed field is caught at compile time in every service.
- **Atomic changes.** Renaming a webhook payload or a model output touches
  multiple services at once; in a monorepo that lands as one reviewable commit
  instead of a coordinated multi-repo release.
- **One CI surface.** Build, typecheck, and test everything together, then gate
  deploys per-service.
- **Shared dev environment.** `docker-compose up` starts Postgres, Redis, the
  API, and the ML service together, which is what a small team needs.

When a monorepo stops being the right call: if the ML team grows independently
with its own release cadence and heavy artifact management, splitting the
Python service into its own repo (with the contract kept in a shared package)
is the natural first split.

Proposed layout:

```text
dev-transparency-ai/
├── apps/
│   ├── web/                  # React + TypeScript + Tailwind + shadcn/ui (this repo today)
│   └── api/                  # Node.js + Express: REST API, auth, GitHub webhooks
├── services/
│   └── ml/                   # Python + FastAPI: inference, narration, LangGraph agents
│       ├── app/              #   FastAPI app
│       ├── agents/           #   LangGraph orchestrator + 7 specialist agents
│       └── models/           #   XGBoost / Prophet / LSTM / Isolation Forest code + registry client
├── packages/
│   └── contracts/            # OpenAPI/JSON-Schema + generated TS/Python types
├── db/
│   └── migrations/           # PostgreSQL migrations (see scaffold/postgres/schema.sql)
├── infra/                    # Docker, Nginx/Kong gateway config
├── docs/
└── scaffold/                 # stubs for the services above (this repo)
```

---

## 2. Multi-agent topology — recommendation: supervisor (Orchestrator + specialists)

**Recommendation: a supervisor topology** implemented with LangGraph: one
`Orchestrator` graph holds the shared state (run metadata, project context,
agent outputs) and routes tasks to the seven specialist agents, each of which
is itself a small graph (so Forecast can run Prophet and LSTM as parallel
branches with a comparison node).

Why supervisor over the alternatives:

- **Deterministic routing + audit trail.** Lucid's core promise is that
  language models never make scoring/forecast/anomaly decisions. A supervisor
  with explicit, testable routing rules makes that guarantee checkable: the
  routing policy is code, the decision nodes are classical ML, and the LLM
  appears only as the Narration agent's internals. In a *swarm* topology,
  agents negotiate routing among themselves (usually LLM-driven), which is
  flexible but hard to audit — unacceptable when a client-facing health score
  must be traceable to the features that produced it.
- **Hierarchical reuse.** Health, Forecast, and Anomaly all consume the same
  feature pipeline. The supervisor lets the Orchestrator share computed
  features across agents (compute once, fan out) rather than each agent
  re-deriving them.
- **Recovery semantics.** LangGraph's checkpointing gives per-run persistence:
  if the Narration call fails, the Orchestrator can resume from the last
  checkpoint without re-running the XGBoost step. Flat pipelines can't do this
  without building it by hand.

Trade-offs to accept: the supervisor is the single point of coordination, so
it must be small, well-tested, and treat agent timeouts as first-class
branches; and new agent types require updating the routing policy (where a
swarm would pick them up implicitly). For seven fixed specialists that is the
right trade.

Agent memory (from reference #2's pattern):

- **Short-term memory** — a per-run thread persisted via LangGraph
  checkpointing (Postgres `checkpoint` tables), with trimming and
  summarization as the conversation grows. Used for narration coherence within
  a run.
- **Long-term memory** — project-scoped `agent_memories` rows (see
  `scaffold/postgres/schema.sql`): each agent writes structured memories
  (e.g. Meeting Agent → decisions; Health Agent → past score explanations),
  retrieves them by project, and deduplicates semantically (embedding-based
  similarity + a dedup key) before insert. This is what lets the Meeting Agent
  remember past decisions without re-deriving them every run.

---

## 3. LLM governance model

The single most important invariant of the system:

> **Classical ML scores. LLMs explain. Never the reverse.**

Enforced structurally:

1. The Health, Forecast, and Anomaly agents receive **feature vectors only** —
   they never see LLM text, and their outputs are scored numbers.
2. The Narration agent receives **model outputs + raw context** and produces
   text. Its output is persisted *with* the model output it narrates
   (`model_outputs.narration_id`), so every sentence is traceable to a
   score.
3. The CodeGen agent may draft code, but its output is a suggestion with an
   explicit "do not auto-apply" contract (see security below).

---

## 4. Observability & evaluation

Every orchestration run gets a `run_id`. The `model_outputs` table stores each
agent's inputs/outputs keyed by run, so we can:

- audit any client-facing statement back to its model output and features;
- rebuild evaluation sets from real runs and re-score offline (scikit-learn
  metrics in `scaffold/python-ml/app/eval.py`);
- detect LLM drift in narration quality via human-labeled eval prompts.

---

## 5. Security & threat model (summary)

Full stubs live in `scaffold/node-api/src/security/`. The high-level posture:

| Asset | Control | Where |
| --- | --- | --- |
| GitHub webhook authenticity | HMAC-SHA256 signature verification | `scaffold/node-api/src/security/hmac.ts` |
| Session tokens | JWT, RS256-signed by the API's private key | `scaffold/node-api/src/security/jwt.ts` |
| GitHub OAuth tokens at rest | AES-256-GCM encryption before insert | `scaffold/node-api/src/security/crypto.ts` |
| LLM-generated code | Read-only GitHub scope by default; CodeGen behind explicit opt-in, always dry-run | agent policy in `scaffold/langgraph` |
| Webhook replay / idempotency | `webhook_events` dedup key (X-GitHub-Delivery) | `scaffold/postgres/schema.sql` |

Threat model notes (reference #3):

- **Least privilege on GitHub scope.** The product only *reads* activity for
  v1. Never request write scope for ingestion; write scope exists solely for
  the CodeGen agent's opt-in "open a draft PR" action, which is off by default
  and rate-limited.
- **Prompt injection surface.** Repository content (commit messages, file
  names, PR text) is attacker-influenceable. The Narration and CodeGen agents
  must treat repo content as untrusted data, not instructions: no tool
  execution from narrated text, output only.
- **Secret rotation.** AES keys and JWT signing keys come from the secret
  manager at boot; `crypto.ts` includes a `keyVersion` so re-encryption on
  rotation is a backfill job, not an outage.
