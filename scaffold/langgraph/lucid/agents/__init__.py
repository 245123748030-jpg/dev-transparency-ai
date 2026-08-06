"""Specialist agents. Each implements `run(AgentInput) -> AgentOutput`."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ..types import AgentName

# Registry used by the orchestrator's router. Importing the classes here also
# forces a single place where new agents register.
REGISTRY: dict[str, str] = {
    "health": "lucid.agents.health.HealthAgent",
    "forecast": "lucid.agents.forecast.ForecastAgent",
    "anomaly": "lucid.agents.anomaly.AnomalyAgent",
    "meeting": "lucid.agents.meeting.MeetingAgent",
    "codegen": "lucid.agents.codegen.CodeGenAgent",
    "narration": "lucid.agents.narration.NarrationAgent",
    "action": "lucid.agents.action.ActionAgent",
}

__all__: list[AgentName] = [
    "health",
    "forecast",
    "anomaly",
    "meeting",
    "codegen",
    "narration",
    "action",
]
