"""MLflow model registry + S3 artifact store client.

Every inference records which registered model version produced it, so a
client-facing number is always traceable to a trained artifact.
"""

from __future__ import annotations

import os
from functools import lru_cache

MLFLOW_TRACKING_URI = os.environ.get("MLFLOW_TRACKING_URI", "http://localhost:5000")
MLFLOW_S3_ENDPOINT_URL = os.environ.get("MLFLOW_S3_ENDPOINT_URL", "http://localhost:9000")
ARTIFACT_BUCKET = os.environ.get("MLFLOW_ARTIFACT_BUCKET", "lucid-models")


@lru_cache(maxsize=16)
def load_model(name: str, stage: str = "Production"):
    """Load a registered model at a pinned version.

    The real implementation:

        import mlflow.pyfunc
        return mlflow.pyfunc.load_model(
            model_uri=f"models:/{name}/{stage}"
        )

    Production promotion happens only after offline eval passes
    (app/eval.py). Models and the code-embedding index live in S3
    (`s3://{ARTIFACT_BUCKET}/`), which MLflow uses as its artifact store.
    """
    raise NotImplementedError(
        "wire to MLflow: set MLFLOW_TRACKING_URI, promote models through "
        "Staging -> Production after eval, then load_model(name, stage)."
    )


def model_version(name: str, stage: str = "Production") -> str:
    """Return the version string recorded alongside each inference."""
    raise NotImplementedError


def save_artifact(local_path: str, key: str) -> None:
    """Upload a trained artifact (or embedding index) to S3."""
    raise NotImplementedError
