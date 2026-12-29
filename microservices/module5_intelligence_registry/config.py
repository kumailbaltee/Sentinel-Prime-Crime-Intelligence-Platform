# Module 5: Criminal Intelligence Registry
# config.py

import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CONFIG = {
    # Database
    "DB_PATH": os.path.join(BASE_DIR, "data", "registry.db"),
    "DATA_DIR": os.path.join(BASE_DIR, "data"),
    "SAMPLE_DATA": os.path.join(BASE_DIR, "data", "sample", "criminal_records.json"),
    "OUTPUTS_DIR": os.path.join(BASE_DIR, "data", "outputs"),

    # Access control
    "JWT_SECRET": os.environ["JWT_SECRET"],

    # Search
    "MAX_SEARCH_RESULTS": 50,

    # API
    "API_PORT": 5004,
}
