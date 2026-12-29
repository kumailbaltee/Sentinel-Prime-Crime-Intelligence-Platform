import os

# ============================================================
# Module 3 - Configuration
# ============================================================

# Paths
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_RAW = os.path.join(BASE_DIR, "data", "raw")
DATA_PROCESSED = os.path.join(BASE_DIR, "data", "processed")
DATA_OUTPUTS = os.path.join(BASE_DIR, "data", "outputs")
MODELS_DIR = os.path.join(BASE_DIR, "models_saved")

# API Settings
API_PORT = 5002
JWT_SECRET = os.environ["JWT_SECRET"]  # Must match Module 1; set via environment

# Model Settings
TFIDF_MAX_FEATURES = 5000
TEST_SIZE = 0.2
RANDOM_STATE = 42

# Threat Levels
THREAT_LEVELS = ["Low", "Medium", "High", "Critical"]
THREAT_COLORS = {
    "Low": "#2ecc71",
    "Medium": "#f39c12",
    "High": "#e67e22",
    "Critical": "#e74c3c"
}