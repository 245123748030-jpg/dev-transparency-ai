"""Anomaly detection — Isolation Forest.

Flags unusual commit/activity patterns from a feature matrix. Returns
structured anomaly records with a severity score and the evidence window.
"""

from __future__ import annotations

from ..models.registry import load_model, model_version


async def predict(features: dict) -> list[dict]:
    """Detect unusual activity windows.

    Returns a list of:
      {"type": str, "severity": float(0-1), "window_start": str,
       "window_end": str, "feature_evidence": {feature: value}}
    """
    model = load_model("lucid-anomaly")  # raises until trained — by design
    _ = model
    raise NotImplementedError(
        "train an Isolation Forest on engineered per-window features, then "
        "map contamination scores to severity + evidence."
    )
