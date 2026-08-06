"""CodeGen Agent — retrieves the closest matching existing code via
embeddings, then drafts a suggestion from a natural-language prompt. The
output is a SUGGESTION only: it is never auto-applied and never merged.

Security posture: suggestions are drafted from repository context that may be
attacker-influenced (commit messages, issue text). The agent treats that
content as untrusted data and does not execute anything it reads.
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory


class CodeGenAgent:
    agent = "codegen"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        prompt = inp.context.get("prompt", "")

        # TODO(ml):
        #   1. embed the prompt
        #   2. retrieve top-k similar code chunks from the repo embeddings
        #      index (postgres pgvector or a dedicated vector store)
        #   3. draft a suggestion via an LLM, grounded in those chunks
        #   4. return diff + rationale + the source chunks it used
        closest_matches = inp.context.get("closest_matches", [])
        suggestion_diff = "--- draft only ---"

        await self.memory.save_memory(
            AgentMemory(
                project_id=inp.project_id,
                agent=self.agent,
                kind="suggestion",
                key=f"suggestion:{inp.run_id}",
                content=f"prompt={prompt[:120]} matches={len(closest_matches)}",
            )
        )

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={
                "prompt": prompt,
                "closest_matches": closest_matches,
                "suggestion": suggestion_diff,
                "apply_mode": "dry_run",  # NEVER auto-apply in v1
            },
        )
