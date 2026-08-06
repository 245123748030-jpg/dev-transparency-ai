"""Meeting Agent — transcribes calls via the Whisper API and extracts
structured decisions. This agent is the canonical example of why long-term
memory matters: past decisions for a project are retrieved (not re-derived)
so the Orchestrator can check commitments across meetings.

LLM usage is permitted here ONLY for extraction/structuring of decisions —
the extracted decisions are facts, not scores.
"""

from __future__ import annotations

from ..memory import MemoryStore
from ..types import AgentInput, AgentOutput, AgentMemory


class MeetingAgent:
    agent = "meeting"

    def __init__(self, memory: MemoryStore):
        self.memory = memory

    async def run(self, inp: AgentInput) -> AgentOutput:
        audio_url = inp.context.get("audio_url")
        transcript = inp.context.get("transcript")

        # TODO(ml): transcribe via Whisper API when no transcript provided:
        #   transcript = await whisper_transcribe(audio_url)
        # then extract decisions:
        #   decisions = await llm_extract_decisions(transcript)  # structured
        decisions: list[dict] = []

        # Persist each decision against a deterministic key so future runs
        # retrieve this project's full decision history instead of
        # re-transcribing old calls.
        for d in decisions:
            await self.memory.save_memory(
                AgentMemory(
                    project_id=inp.project_id,
                    agent=self.agent,
                    kind="decision",
                    key=f"decision:{d.get('date')}:{d.get('slug')}",
                    content=d.get("summary", ""),
                )
            )

        past_decisions = await self.memory.get_memories(
            inp.project_id, self.agent, "decision", limit=50
        )

        return AgentOutput(
            run_id=inp.run_id,
            agent=self.agent,
            status="ok",
            payload={
                "decisions": decisions,
                "decision_history": [m.content for m in past_decisions],
            },
        )
