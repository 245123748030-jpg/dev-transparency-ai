"""Delay forecast — Prophet (baseline) + LSTM (comparison).

The Forecast agent calls this. Prophet gives a transparent trend baseline;
the LSTM attempts sequence patterns; the agent reconciles the two (weighted
median) and reports ensemble agreement as confidence. Both models are
classical ML — the LSTM is a PyTorch network, but it is a scoring model,
not an LLM.

Training pipeline (future): per-project weekly series of
velocity/burndown features labeled with realized delay. Prophet needs no
labels (unsupervised trend extrapolation); LSTM needs labeled historical
delays.
"""

from __future__ import annotations

from ..models.registry import load_model, model_version


async def predict_prophet(series: dict, horizon_days: int) -> dict:
    """Baseline forecast from a weekly series (dict of iso-week -> value)."""
    model = load_model("lucid-forecast-prophet")
    _ = model
    raise NotImplementedError("fit a Prophet model, then predict(horizon_days)")


async def predict_lstm(series: dict, horizon_days: int) -> dict:
    """Comparison forecast from a sequence model."""
    model = load_model("lucid-forecast-lstm")
    _ = model
    raise NotImplementedError("train an LSTM on labeled delay history")


async def predict(series: dict, horizon_days: int) -> dict:
    """Run both and return the reconciled estimate."""
    baseline = await predict_prophet(series, horizon_days)
    lstm = await predict_lstm(series, horizon_days)
    return {
        "baseline": baseline,
        "lstm": lstm,
        "reconciled": baseline,  # TODO: weighted median + agreement
        "model_versions": [model_version("lucid-forecast-prophet"), model_version("lucid-forecast-lstm")],
    }
