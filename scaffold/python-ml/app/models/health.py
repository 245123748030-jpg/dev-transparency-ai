"""Health score model — XGBoost / LightGBM.

Scoring model: takes a STRUCTURED FEATURE VECTOR, returns a 0-100 score and
the top contributing features. No LLM, ever. The training pipeline (not in
scope until real data exists) will:

    - build features from commits/PRs activity (velocity, review latency,
      bus factor proxy, commit hygiene, ...),
    - train XGBoost regressor on labeled "health" outcomes,
    - log the run to MLflow and promote on eval (app/eval.py),
    - then `registry.load_model("lucid-health")` below just works.
"""

from __future__ import annotations

from ..models.registry import load_model, model_version


async def predict(features: dict) -> dict:
    """Predict a project health score from a feature vector.

    Returns {"score": float(0-100), "top_contributors": [...],
             "model_version": str}
    """
    model = load_model("lucid-health")  # raises until trained — by design
    _ = model  # model.predict(...) once trained
    raise NotImplementedError(
        "train lucid-health first (XGBoost), then implement: "
        "score = model.predict(feature_row)[0]"
    )
