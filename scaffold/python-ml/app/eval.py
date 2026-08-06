"""Offline evaluation utilities (scikit-learn).

Runs against collected `model_runs` data (scaffold/postgres/schema.sql),
never in the request path. A model is promotable to Production only when
these pass, per reference #3's "evaluation as a first-class concern".
"""

from __future__ import annotations

from typing import Sequence

from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    precision_recall_fscore_support,
)


def forecast_metrics(actuals: Sequence[float], predicted: Sequence[float]) -> dict:
    """RMSE / MAE for delay forecasts."""
    return {
        "mae": mean_absolute_error(actuals, predicted),
        "rmse": mean_squared_error(actuals, predicted, squared=False),
    }


def anomaly_metrics(labels: Sequence[int], predictions: Sequence[int]) -> dict:
    """Precision / recall / f1 for anomaly flags."""
    precision, recall, f1, _ = precision_recall_fscore_support(
        labels, predictions, average="binary"
    )
    return {"precision": precision, "recall": recall, "f1": f1}


def calibration_error(scores: Sequence[float], outcomes: Sequence[int], bins: int = 10) -> float:
    """Binned calibration error for the health score (does 75 mean 0.75?)."""
    # TODO: reliability-diagram binning. Higher-level:
    #   bin scores into `bins`, compare mean score vs empirical outcome rate,
    #   return mean absolute difference.
    raise NotImplementedError
