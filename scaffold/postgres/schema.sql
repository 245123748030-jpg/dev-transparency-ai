-- ============================================================================
-- Lucid (Dev Transparency AI) — PostgreSQL schema
--
-- Target for the full platform: users, projects, repositories, commits,
-- PRs, model outputs (health / forecast / anomaly), meeting summaries,
-- code suggestions, and the agent memory tables used by the LangGraph
-- scaffold. Migration tooling: one numbered migration per change (e.g.
-- via node-pg-migrate or golang-migrate); this file is the v1 baseline.
--
-- Redis placement (NOT in this schema):
--   * Caching: computed repository stats + weekly digests (key
--     `stats:{repo_id}` / `digest:{repo_id}:{week}`), invalidated on sync.
--   * Job queue: ingestion + notification + meeting-transcription jobs
--     (BullMQ/Redis Streams) consumed by workers.
--   * Rate limiting: GitHub API token budgets.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid
CREATE EXTENSION IF NOT EXISTS vector;     -- pgvector, for agent memory search

-- ---------------------------------------------------------------------------
-- Identity & access
-- ---------------------------------------------------------------------------

CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text UNIQUE NOT NULL,
    name          text,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- GitHub OAuth tokens, encrypted at rest (AES-256-GCM). Never store plaintext.
CREATE TABLE github_connections (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    github_user_id   bigint NOT NULL,
    github_login     text NOT NULL,
    -- ciphertext = iv || auth_tag || encrypted_payload, base64 (see
    -- scaffold/node-api/src/security/crypto.ts). key_version enables
    -- rotation + backfill re-encryption.
    access_token     text NOT NULL,
    token_key_version int NOT NULL DEFAULT 1,
    scopes           text[] NOT NULL DEFAULT '{}',
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, github_user_id)
);

-- ---------------------------------------------------------------------------
-- Source of truth: repositories and their activity
-- ---------------------------------------------------------------------------

CREATE TABLE projects (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name         text NOT NULL,             -- e.g. "meridian-web"
    description  text,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE repositories (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    github_repo_id bigint NOT NULL UNIQUE,
    owner         text NOT NULL,
    name          text NOT NULL,
    default_branch text NOT NULL DEFAULT 'main',
    language      text,
    html_url      text,
    is_active     boolean NOT NULL DEFAULT true,
    last_synced_at timestamptz,
    UNIQUE (project_id, github_repo_id)
);

CREATE TABLE commits (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id  uuid NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    sha            text NOT NULL,
    author_name    text NOT NULL,
    author_email   text,
    message_subject text NOT NULL,
    message        text,
    authored_at    timestamptz NOT NULL,
    additions      int  NOT NULL DEFAULT 0,
    deletions      int  NOT NULL DEFAULT 0,
    files_changed  int  NOT NULL DEFAULT 0,
    files          jsonb NOT NULL DEFAULT '[]',
    explanation    text,                     -- narration output (nullable until generated)
    UNIQUE (repository_id, sha)
);
CREATE INDEX commits_repo_time_idx  ON commits (repository_id, authored_at DESC);
CREATE INDEX commits_project_time_idx ON commits (authored_at DESC);

CREATE TABLE pull_requests (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id uuid NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    number        int NOT NULL,
    title         text NOT NULL,
    state         text NOT NULL CHECK (state IN ('open', 'merged', 'closed')),
    author        text NOT NULL,
    created_at    timestamptz NOT NULL,
    merged_at     timestamptz,
    additions     int NOT NULL DEFAULT 0,
    deletions     int NOT NULL DEFAULT 0,
    changed_files int NOT NULL DEFAULT 0,
    explanation   text,
    UNIQUE (repository_id, number)
);
CREATE INDEX pull_requests_repo_time_idx ON pull_requests (repository_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Model outputs — every number a client ever sees lives here, keyed by run
-- so it can be audited and rebuilt offline.
-- ---------------------------------------------------------------------------

CREATE TABLE model_runs (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    trigger       text NOT NULL,            -- 'webhook' | 'schedule' | 'manual'
    status        text NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running', 'completed', 'failed')),
    started_at    timestamptz NOT NULL DEFAULT now(),
    completed_at  timestamptz
);

CREATE TABLE health_scores (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_run_id  uuid NOT NULL REFERENCES model_runs(id) ON DELETE CASCADE,
    repository_id uuid NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    score         numeric(5,2) NOT NULL,    -- 0-100
    model_version text NOT NULL,            -- MLflow registered version
    feature_snapshot jsonb NOT NULL,        -- the exact features used
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX health_scores_repo_time_idx ON health_scores (repository_id, created_at DESC);

CREATE TABLE delay_forecasts (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_run_id   uuid NOT NULL REFERENCES model_runs(id) ON DELETE CASCADE,
    repository_id  uuid NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    horizon_days   int NOT NULL,
    baseline_delay_days numeric(6,2),       -- Prophet
    lstm_delay_days     numeric(6,2),       -- LSTM comparison
    reconciled_delay_days numeric(6,2),     -- final estimate
    confidence     numeric(4,3),
    model_versions jsonb NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE anomaly_records (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_run_id  uuid NOT NULL REFERENCES model_runs(id) ON DELETE CASCADE,
    repository_id uuid NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    anomaly_type  text NOT NULL,            -- 'quiet_period' | 'batch_commit' | ...
    severity      numeric(4,3) NOT NULL,    -- 0-1 isolation score
    window_start  timestamptz NOT NULL,
    window_end    timestamptz NOT NULL,
    feature_evidence jsonb NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Narration provenance: each plain-English sentence block is linked to the
-- model outputs it describes.
CREATE TABLE narrations (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_run_id  uuid NOT NULL REFERENCES model_runs(id) ON DELETE CASCADE,
    agent         text NOT NULL,
    input_hashes  jsonb NOT NULL,           -- hashes of the outputs narrated
    text          text NOT NULL,
    model         text,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Meeting transcripts & decisions
-- ---------------------------------------------------------------------------

CREATE TABLE meeting_summaries (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    meeting_at    timestamptz NOT NULL,
    transcript_url text,
    summary       text NOT NULL,
    decisions     jsonb NOT NULL DEFAULT '[]',  -- [{date, slug, summary}]
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Code suggestions (never auto-applied)
-- ---------------------------------------------------------------------------

CREATE TABLE code_suggestions (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    prompt        text NOT NULL,
    closest_matches jsonb NOT NULL DEFAULT '[]',  -- retrieved chunks + scores
    suggestion    text NOT NULL,             -- the diff, draft only
    applied       boolean NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Agent memory (LangGraph scaffold's long-term store)
-- ---------------------------------------------------------------------------

CREATE TABLE agent_memories (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id   uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    agent        text NOT NULL,              -- health | forecast | anomaly | meeting | codegen | narration | action
    kind         text NOT NULL,              -- decision | score_explanation | anomaly | suggestion | alert
    key          text NOT NULL,              -- deterministic dedup key
    content      text NOT NULL,
    embedding    vector(768),                -- model-dependent dims; nullable
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, agent, key)
);
CREATE INDEX agent_memories_project_idx ON agent_memories (project_id, agent, created_at DESC);

-- LangGraph short-term checkpointing (per-run thread state):
--   CREATE TABLE checkpoints / checkpoint_writes / checkpoint_blobs
-- as generated by `langgraph.checkpoint.postgres.PostgresSaver.setup()`.
-- These give the Orchestrator resume + trim + summarize semantics.

-- ---------------------------------------------------------------------------
-- Webhooks (idempotency + replay protection)
-- ---------------------------------------------------------------------------

CREATE TABLE webhook_events (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    github_delivery_id text NOT NULL UNIQUE, -- X-GitHub-Delivery
    repository_id  uuid REFERENCES repositories(id) ON DELETE SET NULL,
    event_type     text NOT NULL,            -- 'push' | 'pull_request' | ...
    payload        jsonb NOT NULL,
    signature_valid boolean NOT NULL,
    processed_at   timestamptz,
    received_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Weekly digests (the v1 "explain" output, denormalized for fast reads)
-- ---------------------------------------------------------------------------

CREATE TABLE weekly_digests (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    week_start    date NOT NULL,
    headline      text NOT NULL,
    content       text NOT NULL,
    stats         jsonb NOT NULL,            -- {commits, prs_merged, additions, deletions, active_days, contributors}
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, week_start)
);
