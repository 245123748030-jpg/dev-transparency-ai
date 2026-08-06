"""The Orchestrator — a LangGraph supervisor that routes tasks to the seven
specialist agents (see docs/architecture.md §2 for the topology rationale).

Graph shape:

    START -> compute_features
             └─┬─> health ──┐
               ├─> forecast ─┤
               ├─> anomaly ──┼─> action -> narration -> END
               └─> meeting ──┘          (optional)
    (codegen runs only when the task asks for it; it feeds narration too)

Invariants enforced by structure:
  - Narration is ALWAYS last: LLM text can only summarize finished
    structured outputs, never feed a scoring decision.
  - Scoring agents (health/forecast/anomaly) run in parallel on shared
    features and never call an LLM.
"""

from __future__ import annotations

from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from .agents.health import HealthAgent
from .agents.forecast import ForecastAgent
from .agents.anomaly import AnomalyAgent
from .agents.meeting import MeetingAgent
from .agents.codegen import CodeGenAgent
from .agents.narration import NarrationAgent
from .agents.action import ActionAgent
from .memory import MemoryStore
from .types import AgentInput, AgentOutput


class OrchestratorState(TypedDict, total=False):
    input: AgentInput
    features: dict[str, Any]
    outputs: dict[str, dict[str, Any]]
    final: AgentOutput


class Orchestrator:
    def __init__(self, memory: MemoryStore):
        self.memory = memory
        self.agents = {
            "health": HealthAgent(memory),
            "forecast": ForecastAgent(memory),
            "anomaly": AnomalyAgent(memory),
            "meeting": MeetingAgent(memory),
            "codegen": CodeGenAgent(memory),
            "narration": NarrationAgent(memory),
            "action": ActionAgent(memory),
        }
        self.graph = self._build_graph().compile(
            # TODO(memory): checkpointer=self.memory.get_checkpointer()
            # gives short-term (per-thread) run memory + resume semantics.
        )

    # ---- nodes ----------------------------------------------------------

    async def compute_features(self, state: OrchestratorState) -> dict[str, Any]:
        """Engineer structured features from raw activity (commits, PRs,
        file changes). Deterministic; no LLM. This is the single feature
        computation shared by health/forecast/anomaly."""
        raw = state["input"].context.get("activity", {})
        return {"features": {"velocity": 0.0, "activity_raw": raw}}  # TODO(ml)

    async def run_agent(self, name: str) -> Any:
        async def _node(state: OrchestratorState) -> dict[str, Any]:
            inp = state["input"].model_copy(
                update={"context": {**state["input"].context, "features": state.get("features", {}),
                                    "outputs": state.get("outputs", {})}}
            )
            out = await self.agents[name].run(inp)
            return {"outputs": {**state.get("outputs", {}), name: out.payload}}
        return _node

    async def narrate(self, state: OrchestratorState) -> dict[str, Any]:
        inp = state["input"].model_copy(
            update={"context": {**state["input"].context, "outputs": state.get("outputs", {})}}
        )
        out = await self.agents["narration"].run(inp)
        return {"final": out}

    # ---- graph ----------------------------------------------------------

    def _build_graph(self) -> StateGraph:
        g = StateGraph(OrchestratorState)
        g.add_node("features", self.compute_features)
        for name in ("health", "forecast", "anomaly", "meeting"):
            g.add_node(name, self.run_agent(name))
        g.add_node("action", self.run_agent("action"))
        g.add_node("codegen", self.run_agent("codegen"))
        g.add_node("narration", self.narrate)

        g.add_edge(START, "features")
        # Parallel scoring fan-out from shared features.
        for name in ("health", "forecast", "anomaly", "meeting"):
            g.add_edge("features", name)
            g.add_edge(name, "action")

        # CodeGen only when the task asks for it; otherwise skip.
        g.add_conditional_edges(
            "features",
            lambda s: "codegen" if s["input"].task == "generate_code" else "action",
            {"codegen": "codegen", "action": "action"},
        )
        g.add_edge("codegen", "action")

        # Narration is always last and wraps every structured output.
        g.add_edge("action", "narration")
        g.add_edge("narration", END)
        return g

    async def run(self, task_input: AgentInput) -> AgentOutput:
        """Entry point used by the API service (see scaffold/python-ml)."""
        result = await self.graph.ainvoke(
            {"input": task_input, "outputs": {}},
            config={"configurable": {"thread_id": task_input.run_id}},
        )
        return result["final"]


if __name__ == "__main__":
    import asyncio

    async def smoke() -> None:
        orch = Orchestrator(MemoryStore())
        out = await orch.run(
            AgentInput(
                run_id="smoke-1",
                project_id=1,
                task="score_health",
                context={"activity": {}},
            )
        )
        print(out.model_dump())

    asyncio.run(smoke())
