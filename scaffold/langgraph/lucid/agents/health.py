"""Health Agent — runs the XGBoost/LightGBM model to produce a project
health score (0-100). Scoring is classical ML on structured features only.

GOVERNANCE: this agent must never call an LLM. It returns numbers; the
Narration agent turns them into sentences.
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory


class HealthAgent:
    agent = "health"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        features = inp.context.get("features", {})
        # TODO(ml): call the model runner in the FastAPI service:
        #   score, contributions = await ml_health_predict(features)
        # where ml_health_predict loads the registered XGBoost artifact from
        # the MLflow registry (see services/ml/models/registry.py).
        score = features.get("velocity", 50.0)  # placeholder, NOT a real score
        contribution = {"feature": "velocity", "direction": +1}

        # Persist a project-scoped memory of this score so later runs can
        # explain change over time without re-deriving the past.
        await self.memory.save_memory(
            AgentMemory(
                project_id=inp.project_id,
                agent=self.agent,
                kind="score_explanation",
                key=f"health:{inp.run_id}",
                content=f"health_score={score:.1f}",
            )
        )
        past = await self.memory.get_memories(inp.project_id, self.agent, "score_explanation")

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={
                "score": score,
                "top_contributors": [contribution],
                "prior_scores": [m.content for m in past[:12]],
            },
        )
