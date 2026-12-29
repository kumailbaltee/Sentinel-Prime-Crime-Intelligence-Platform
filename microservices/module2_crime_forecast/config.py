# config.py
# Configuration for Module 2 - Crime Forecast Engine

# Data paths
RAW_DATA_PATH = "data/raw/crime_data.csv"
CLEANED_DATA_PATH = "data/processed/cleaned_data.csv"
FEATURES_DATA_PATH = "data/processed/feature_engineered_data.csv"
PREDICTIONS_PATH = "data/outputs/predictions.csv"
HEATMAP_PATH = "data/outputs/crime_hotspot_map.html"
ALERTS_PATH = "data/outputs/high_risk_alerts.csv"

# Model paths
RF_MODEL_PATH = "models_saved/random_forest_model.pkl"
LR_MODEL_PATH = "models_saved/logistic_regression_model.pkl"
SCALER_PATH = "models_saved/scaler.pkl"
FEATURES_LIST_PATH = "models_saved/feature_columns.pkl"

# API settings
API_HOST = "127.0.0.1"
API_PORT = 5001

# Model parameters
RANDOM_STATE = 42
TEST_SIZE = 0.2

# Risk thresholds
HIGH_RISK_THRESHOLD = 70
MEDIUM_RISK_THRESHOLD = 40

print(" Config loaded")