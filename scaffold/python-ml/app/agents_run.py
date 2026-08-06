"""Bridge between the FastAPI service and the LangGraph package
(scaffold/langgraph). The orchestrator lives in its own package so the
agent code has no FastAPI/HTTP dependencies.
"""

from __future__ import annotations

import os
from typing import Any

from lucid.memory import MemoryStore
from lucid.orchestrator import Orchestrator
from lucid.types import AgentInput

_orchestrator: Orchestrator | None = None


def get_orchestrator() -> Orchestrator:
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = Orchestrator(MemoryStore())
    return _orchestrator


async def run_agents(run_id: str, project_id: int, task: str, context: dict[str, Any]) -> dict[str, Any]:
    """Execute an orchestration run and return the final (narrated) output."""
    orch = get_orchestrator()
    out = await orch.run(
        AgentInput(run_id=run_id, project_id=project_id, task=task, context=context)
    )
    return out.model_dump()
