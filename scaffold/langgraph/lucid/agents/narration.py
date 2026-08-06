"""Narration Agent — translates every other agent's structured output into
plain English. This is the ONLY agent licensed to call an LLM for
explanation. It never produces scores, forecasts, or anomaly decisions; it
receives them as facts and explains.

Every narration is persisted alongside the model output it narrates (see
`model_outputs.narration_id` in scaffold/postgres/schema.sql) so each
sentence is traceable to the numbers behind it.
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory


class NarrationAgent:
    agent = "narration"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        outputs = inp.context.get("outputs", {})  # other agents' payloads

        # TODO(ml): build a grounded prompt from the structured outputs and
        # call the LLM. Enforce in the prompt AND in validation:
        #   - do not add numbers that are not in `outputs`
        #   - do not editorialize beyond the data
        #   - if the data is missing, say so instead of inventing
        narration = (
            "Narration placeholder: the orchestrator will replace this with "
            "a grounded plain-English explanation of the structured outputs."
        )

        await self.memory.save_memory(
            AgentMemory(
                project_id=inp.project_id,
                agent=self.agent,
                kind="narration",
                key=f"narration:{inp.run_id}",
                content=narration,
            )
        )

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={"narrated_outputs": sorted(outputs.keys())},
            narration=narration,
        )
