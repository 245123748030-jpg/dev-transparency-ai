# Lucid — ML inference service (scaffold)

FastAPI service that owns every scoring model and the LangGraph agents. It
exposes thin HTTP endpoints the Node API calls after ingestion:

| Endpoint | Model | Notes |
| --- | --- | --- |
| `POST /infer/health` | XGBoost / LightGBM | project health score 0-100 |
| `POST /infer/forecast` | Prophet (baseline) + LSTM (comparison) | delay forecast, days |
| `POST /infer/anomaly` | Isolation Forest | unusual activity windows |
| `POST /narrate` | LLM (explanation only) | plain-English narration |
| `POST /agents/run` | LangGraph orchestrator | end-to-end agent run |

## Model training / inference plug points

- `app/models/health.py`, `forecast.py`, `anomaly.py` — each has a
  `predict()` with the exact place where the trained artifact is loaded and
  applied. **No training code yet** — we have no real data. The functions are
  the contract the training pipeline will fill.
- `app/models/registry.py` — MLflow model registry + S3 artifact store:
  load the registered model by version, cache it in-process, and record
  `model_version` on every inference so outputs stay auditable.
- `app/eval.py` — scikit-learn evaluation utilities (RMSE/MAE for forecast,
  precision/recall for anomaly, calibration for health) run offline against
  collected `model_runs` data; nothing here blocks the API.

## MLflow / S3

- **MLflow tracking**: log params, metrics, and artifacts per training run.
- **Model registry**: promote a model to `Staging` → `Production` only after
  offline eval passes. `registry.py::load_model` pins to a registered
  version, so inference never silently uses a retrained model.
- **S3**: stores model artifacts and the code-embedding index used by the
  CodeGen agent's closest-match retrieval.

## Run

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
