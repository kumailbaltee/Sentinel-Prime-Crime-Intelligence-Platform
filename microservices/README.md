# Microservices — per-module Flask AI services

This directory holds the **per-module Flask microservices** required by the
project proposal:

> *"These AI models will be independently developed and integrated with the
> main system through Flask-based microservices to ensure original model
> implementation and seamless communication with other system modules."*

Each service owns one module's model lifecycle — data generation, feature
engineering, training, evaluation, inference and visualisation — and exposes
its own HTTP API.

| Service | Module | Port | Entry point |
|---------|--------|------|-------------|
| `module2_crime_forecast` | M2 — Crime Forecast Engine | 5001 | `main.py` |
| `module3_threat_intel` | M3 — Threat Intelligence Analyzer | 5002 | `main.py` |
| `module4_behavior_profiler` | M4 — Criminal Behaviour Profiler | 5003 | `main.py` |
| `module5_intelligence_registry` | M5 — Criminal Intelligence Registry | 5004 | `main.py` |
| `module6_case_management` | M6 — Case & Investigation Management | 5005 | `main.py` |

---

## How this relates to `apps/ml-service`

There are two Python tiers in the platform, and they serve different purposes.
This distinction is deliberate — it is not leftover duplication.

### `apps/ml-service` — the consolidated AI runtime

A single Flask application that exposes **one endpoint per model family** and
is what the API server actually calls at `ML_SERVICE_URL` (default
`http://localhost:8000`).

| Endpoint | Model | Called by |
|----------|-------|-----------|
| `POST /predict` | Crime forecast classifier | `apps/server/controllers/forecastController.js` |
| `GET /hotspots` | Aggregated district risk surface | `forecastController.js` |
| `GET /metrics` | Precision / recall / F1 | `forecastController.js` |
| `POST /threat/analyze` | Threat classifier + entity extractor | `threatController.js` |
| `POST /profiler/score-risk` | Offender risk scorer | `profilerController.js` |
| `POST /profiler/network` | Co-offender network builder | `profilerController.js` |

It holds the **trained artefacts** (`model.pkl`, `encoders.pkl`,
`tfidf_vectorizer.pkl`), the evaluation metrics and the datasets.

### `microservices/` — the per-module services

Each directory is a **self-contained, independently deployable** service for
one module. It contains that module's full source tree (`src/api`,
`src/models`, `src/preprocessing`, `src/prediction`, `src/visualization`),
its own `requirements.txt`, its own `Dockerfile`, its own `config.py` with
its own port, its own `tests/`, its own `notebooks/` and its own
`models_saved/` artefacts.

### Which one should you use?

| Situation | Use |
|-----------|-----|
| Running the platform as a whole | `apps/ml-service` (this is what the API server is wired to) |
| Demonstrating the proposal's per-module microservice architecture | `microservices/` — each can be started, tested and deployed on its own |
| Developing or re-training one module's model | The relevant `microservices/moduleN_*/` tree, then export the artefact into `apps/ml-service/models/` |
| Scaling analytics independently of the main API | `microservices/` behind the Nginx `/ml/` route |

Both tiers read the same training data and are evaluated against the same
metrics, so a model trained in a microservice can be promoted into the
consolidated runtime by copying its artefact across.

---

## Running a microservice

```bash
cd microservices/module3_threat_intel
pip install -r requirements.txt
python main.py
```

The service listens on the port declared in its own `config.py`
(`API_PORT = 5002` for module 3) and exposes a health endpoint at `/health`.

## Containerised

```bash
cd microservices/module2_crime_forecast
docker build -t sentinel-module2 .
docker run -p 5001:5001 sentinel-module2
```

## Tests

```bash
cd microservices/module3_threat_intel
python -m pytest tests/ -v
```

---

## Modules 7 and 8

Modules 7 (Digital Evidence Vault) and Module 8 (Field Operations Command
Center) are **not** machine-learning modules — they are implemented entirely
in the Node/Express API tier (`apps/server/controllers/vaultController.js` and
`operationsController.js`) and the React client. There is deliberately no
Python service for them, because there is no model to serve.
