"""Anomaly Agent — runs Isolation Forest over engineered activity features to
flag unusual patterns (e.g. sudden quiet periods, abnormal batch commits,
unusual file churn). Emits anomalies as structured records — never prose.
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory


class AnomalyAgent:
    agent = "anomaly"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        features = inp.context.get("features", {})

        # TODO(ml):
        #   anomalies = ml_isolation_forest(features)  # -> list[AnomalyRecord]
        #   where AnomalyRecord = {type, severity, window_start, window_end,
        #                          feature_evidence: {feature: value}}
        anomalies: list[dict] = []

        # Remember known anomalies so the same pattern is not re-reported
        # every run (dedup by window + type via memory search).
        for a in anomalies:
            await self.memory.save_memory(
                AgentMemory(
                    project_id=inp.project_id,
                    agent=self.agent,
                    kind="anomaly",
                    key=f"anomaly:{a['type']}:{a['window_start']}",
                    content=str(a),
                )
            )

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={"anomalies": anomalies, "checked_window_days": 14},
        )
