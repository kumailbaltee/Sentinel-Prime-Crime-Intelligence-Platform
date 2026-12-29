# Module 6: Case & Investigation Management
# config.py

import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CONFIG = {
    # Database
    "DB_PATH": os.path.join(BASE_DIR, "data", "cases.db"),
    "DATA_DIR": os.path.join(BASE_DIR, "data"),
    "SAMPLE_DATA": os.path.join(BASE_DIR, "data", "sample", "cases.json"),
    "OUTPUTS_DIR": os.path.join(BASE_DIR, "data", "outputs"),

    # Case ID format: FIR-YYYY-NNNNNN
    "CASE_ID_PREFIX": "FIR",

    # JWT
    "JWT_SECRET": os.environ["JWT_SECRET"],

    # Case statuses
    "CASE_STATUSES": ["Open", "Active", "Closed", "Archived"],

    # API
    "API_PORT": 5005,
}
