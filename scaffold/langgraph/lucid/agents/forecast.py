"""Forecast Agent — predicts delivery delay. Prophet provides the baseline
trend forecast; an LSTM provides a comparison; the agent emits both plus a
reconciled estimate. All classical ML — no LLM.

The agent's memory stores past forecasts per project so the Orchestrator can
compare accuracy over time (are we getting better at predicting?).
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory


class ForecastAgent:
    agent = "forecast"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        series = inp.context.get("series", {})  # per-week commit/velocity series
        horizon_days = inp.context.get("horizon_days", 21)

        # TODO(ml): load artifacts via services/ml/models/registry.py and run:
        #   baseline = ml_prophet_forecast(series, horizon_days)
        #   lstm     = ml_lstm_forecast(series, horizon_days)
        #   reconciled = reconcile(baseline, lstm)  # e.g. weighted median
        baseline = {"delay_days": 3.0}  # placeholders, not real forecasts
        lstm = {"delay_days": 4.2}
        reconciled = 3.6

        await self.memory.save_memory(
            AgentMemory(
                project_id=inp.project_id,
                agent=self.agent,
                kind="forecast",
                key=f"forecast:{inp.run_id}",
                content=f"reconciled_delay_days={reconciled:.1f}",
            )
        )

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={
                "horizon_days": horizon_days,
                "baseline": baseline,
                "lstm": lstm,
                "reconciled_delay_days": reconciled,
                "confidence": 0.8,  # placeholder from ensemble agreement
            },
        )
