# Lucid — LangGraph agent orchestration (scaffold)

Python package implementing the supervisor topology described in
`docs/architecture.md`:

- `lucid/types.py` — the input/output contracts shared by all agents
  (the "interface" every agent implements).
- `lucid/memory.py` — Postgres-backed agent memory: short-term run memory
  (LangGraph checkpointer) and long-term project-scoped memories with
  semantic search + dedup placeholders.
- `lucid/agents/` — the seven specialist agents. Each implements
  `run(input: AgentInput) -> AgentOutput`. Model calls are stubbed at
  `from ... import ml_*` import points — wire them to the FastAPI service's
  model runners (see `../python-ml`).
- `lucid/orchestrator.py` — the LangGraph `StateGraph` supervisor that routes
  tasks: features → (Health, Forecast, Anomaly) in parallel → optional
  Meeting/CodeGen → Action → Narration (always last — LLMs explain, they
  never score) → END.

## Run

```bash
pip install -r requirements.txt
export DATABASE_URL=postgres://localhost:5432/lucid
python -m lucid.orchestrator            # runs the smoke-test graph
```

## Memory pattern (per reference #2)

- **Short-term**: LangGraph checkpointing (thread per run). See
  `memory.py::get_checkpointer` — swap in a `PostgresSaver` backed by the
  `checkpoint_*` tables from `../postgres/schema.sql`.
- **Long-term**: `agent_memories` table. Each agent stores structured
  memories (`kind` + dedup `key`), retrieves by project, and
  `search_memories` runs embedding similarity (pgvector) with a cosine
  threshold for dedup before insert.

## LLM governance

The `narration.py` agent is the **only** place an LLM is called. Health,
Forecast, and Anomaly must never call an LLM: they consume feature vectors
and return numbers.
