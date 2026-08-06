"""Action Agent — triggers notifications and alerts based on other agents'
outputs. Deliberately rule-based (thresholds over structured payloads), so
what fires and why is always explainable and auditable.

Governance: the Action agent consumes scores/anomalies/forecasts and maps
them to channels (slack, email, in-app) via explicit rules. It never decides
based on free-form LLM text.
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory

# Example rules — thresholds are placeholders to calibrate once real model
# outputs exist.
RULES = [
    {"on": "anomaly.severity", "gte": 0.8, "channel": "slack", "label": "critical"},
    {"on": "health.score", "lt": 40.0, "channel": "email", "label": "health_drop"},
    {"on": "forecast.delay_days", "gte": 5.0, "channel": "in_app", "label": "delay_risk"},
]


class ActionAgent:
    agent = "action"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        outputs = inp.context.get("outputs", {})
        triggered: list[dict] = []

        for rule in RULES:
            path, operator, threshold = rule["on"], rule.get("gte"), rule.get("lt")
            value = self._resolve(outputs, path)
            if value is None:
                continue
            if (operator == "gte" and value >= threshold) or (
                operator == "lt" and value < threshold
            ):
                triggered.append(
                    {
                        "rule": rule["label"],
                        "channel": rule["channel"],
                        "value": value,
                    }
                )

        # TODO(ml): dispatch through the notification worker
        # (scaffold/node-api/src/workers/notifications.ts), deduped per
        # (project, rule, window) so the same alert doesn't fire every run.

        for t in triggered:
            await self.memory.save_memory(
                AgentMemory(
                    project_id=inp.project_id,
                    agent=self.agent,
                    kind="alert",
                    key=f"alert:{t['rule']}:{inp.run_id}",
                    content=str(t),
                )
            )

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={"triggered": triggered, "rule_count": len(RULES)},
        )

    @staticmethod
    def _resolve(outputs: dict, path: str):
        cur: object = outputs
        for part in path.split("."):
            if not isinstance(cur, dict):
                return None
            cur = cur.get(part)
        return cur if isinstance(cur, (int, float)) else None
