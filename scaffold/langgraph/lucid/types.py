"""Shared contracts for the Lucid agent system.

Every agent implements the same narrow interface:

    def run(input: AgentInput) -> AgentOutput

`AgentInput.context` carries whatever the Orchestrator has computed for this
task (feature vectors, raw commits, transcripts, prompts). The Orchestrator
merges each agent's `AgentOutput.payload` into the run state, and only the
Narration agent produces `narration` text.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class AgentInput(BaseModel):
    """What the Orchestrator hands to a specialist agent."""

    run_id: str
    project_id: int
    task: str = Field(
        description="Short task label, e.g. 'score_health', 'summarize_week'"
    )
    context: dict[str, Any] = Field(
        default_factory=dict,
        description="Feature vectors / raw data / prior agent outputs",
    )


class AgentOutput(BaseModel):
    """What a specialist agent returns to the Orchestrator."""

    run_id: str
    agent: str
    status: Literal["ok", "error", "skipped"]
    payload: dict[str, Any] = Field(
        default_factory=dict,
        description="Machine-readable result. NEVER free-form prose for "
        "scoring agents — prose belongs in `narration`.",
    )
    narration: str | None = Field(
        default=None,
        description="Plain-English text. Only the Narration agent sets this.",
    )
    error: str | None = None


class AgentMemory(BaseModel):
    """A long-term, project-scoped memory row an agent persists/retrieves."""

    project_id: int
    agent: str
    kind: str = Field(description="e.g. 'decision', 'score_explanation', 'suggestion'")
    key: str = Field(description="Deterministic dedup key (e.g. 'decision:2024-03-01')")
    content: str
    embedding: list[float] | None = None
    created_at: float = 0.0


# Convenience: every agent registers itself for the orchestrator's router.
AgentName = Literal[
    "health",
    "forecast",
    "anomaly",
    "meeting",
    "codegen",
    "narration",
    "action",
]
