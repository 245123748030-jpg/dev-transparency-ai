"""Agent memory, Postgres-backed (pattern from the memory-in-LLMs reference).

Two stores:

1. **Short-term run memory** — LangGraph checkpointing. Swap the placeholder
   below for a `langgraph.checkpoint.postgres.PostgresSaver` pointed at the
   `checkpoint_*` tables in `scaffold/postgres/schema.sql`.

2. **Long-term project memory** — the `agent_memories` table. Agents persist
   structured memories, retrieve them by project, and search semantically via
   pgvector embeddings with a cosine-similarity threshold used for dedup.
"""

from __future__ import annotations

import os
from typing import Any

from .types import AgentMemory

DATABASE_URL = os.environ.get("DATABASE_URL", "postgres://localhost:5432/lucid")


class MemoryStore:
    """Thin, typed wrapper over the `agent_memories` table."""

    def __init__(self, pool: Any | None = None):
        # TODO(ml): open an asyncpg / psycopg3 pool from DATABASE_URL.
        self._pool = pool

    # ---- long-term memory ----------------------------------------------

    async def save_memory(self, memory: AgentMemory) -> None:
        """Upsert by (agent, key, project_id).

        The `key` is a deterministic dedup key (e.g. meeting
        'decision:2024-03-01'). For fuzzy dedup, run
        `search_memories` first and skip the insert when an existing memory
        scores above `cosine_threshold`.
        """
        # TODO(ml):
        #   SELECT 1 FROM agent_memories
        #    WHERE agent=$1 AND project_id=$2 AND key=$3
        #   -- if no row: INSERT (embedding via an embedding service)
        raise NotImplementedError("wire to scaffold/postgres/schema.sql")

    async def get_memories(
        self, project_id: int, agent: str, kind: str | None = None, limit: int = 20
    ) -> list[AgentMemory]:
        """Most recent memories for a project (and optional kind)."""
        raise NotImplementedError

    async def search_memories(
        self,
        project_id: int,
        agent: str,
        query_embedding: list[float],
        k: int = 5,
        cosine_threshold: float = 0.9,
    ) -> list[AgentMemory]:
        """Semantic retrieval via pgvector cosine distance.

        Also the dedup check: candidates above `cosine_threshold` are
        considered duplicates of what's being inserted.
        """
        # TODO(ml):
        #   SELECT ... FROM agent_memories
        #    WHERE project_id=$1 AND agent=$2
        #    ORDER BY embedding <=> $3::vector
        #    LIMIT $4
        raise NotImplementedError

    # ---- short-term memory (run checkpointing) --------------------------

    def get_checkpointer(self) -> Any:
        """LangGraph checkpointer for thread-per-run short-term memory.

        The real implementation returns a PostgresSaver:

            from langgraph.checkpoint.postgres import PostgresSaver
            saver = PostgresSaver.from_conn_string(DATABASE_URL)
            saver.setup()
            return saver

        PostgresSaver manages trimming/summarization of long threads via
        `checkpoint_writes` with `writes_filter` — see the memory tutorial's
        short-term memory section.
        """
        raise NotImplementedError
