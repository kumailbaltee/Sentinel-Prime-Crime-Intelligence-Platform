# Module 4: Criminal Behavior Profiler
# config.py

import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CONFIG = {
    # Data paths
    "DATA_DIR": os.path.join(BASE_DIR, "data"),
    "RAW_DATA": os.path.join(BASE_DIR, "data", "sample", "offenders.json"),
    "OUTPUTS_DIR": os.path.join(BASE_DIR, "data", "outputs"),
    "MODELS_DIR": os.path.join(BASE_DIR, "models_saved"),

    # Risk scoring thresholds
    "HIGH_RISK_THRESHOLD": 0.70,
    "MEDIUM_RISK_THRESHOLD": 0.40,

    # Watchlist auto-flag threshold
    "WATCHLIST_THRESHOLD": 0.75,

    # Clustering
    "N_CLUSTERS": 4,

    # API
    "API_PORT": 5003,
    "JWT_SECRET": os.environ["JWT_SECRET"],
}
