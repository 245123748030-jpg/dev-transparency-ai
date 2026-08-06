"""FastAPI application for the Lucid ML service.

Endpoints:
  GET  /health          liveness
  POST /infer/health    XGBoost health score
  POST /infer/forecast  Prophet + LSTM delay forecast
  POST /infer/anomaly   Isolation Forest anomalies
  POST /narrate         plain-English narration (LLM, explanation only)
  POST /agents/run      end-to-end LangGraph orchestration run
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel

from .agents_run import run_agents  # langgraph orchestrator entry
from .models import anomaly, forecast, health

app = FastAPI(title="Lucid ML service", version="0.1.0")


class InferRequest(BaseModel):
    project_id: int
    features: dict[str, Any]


class NarrateRequest(BaseModel):
    run_id: str
    project_id: int
    outputs: dict[str, Any]  # structured model outputs to explain


class AgentsRunRequest(BaseModel):
    run_id: str
    project_id: int
    task: str
    context: dict[str, Any] = {}


@app.get("/health")
async def healthcheck() -> dict:
    return {"status": "ok"}


@app.post("/infer/health")
async def infer_health(req: InferRequest) -> dict:
    return await health.predict(req.features)


@app.post("/infer/forecast")
async def infer_forecast(req: InferRequest) -> dict:
    series = req.features.get("series", {})
    horizon = req.features.get("horizon_days", 21)
    return await forecast.predict(series, horizon)


@app.post("/infer/anomaly")
async def infer_anomaly(req: InferRequest) -> dict:
    return {"anomalies": await anomaly.predict(req.features)}


@app.post("/narrate")
async def narrate(req: NarrateRequest) -> dict:
    # Narration only: the LLM receives finished structured outputs and
    # returns explanation text. It never decides anything.
    return {"narration": "grounded plain-English explanation of outputs"}  # TODO: LLM


@app.post("/agents/run")
async def agents_run(req: AgentsRunRequest) -> dict:
    return await run_agents(req.run_id, req.project_id, req.task, req.context)
