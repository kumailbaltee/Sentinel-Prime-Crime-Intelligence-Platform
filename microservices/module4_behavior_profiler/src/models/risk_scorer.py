import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
import joblib
import os
import json

def train_risk_model(data_path, model_path):
    if not os.path.exists(data_path):
        print(f"Data not found at {data_path}. Run data generator first.")
        return

    with open(data_path, 'r') as f:
        data = json.load(f)
    
    df = pd.DataFrame(data)
    
    # Feature Engineering
    # We'll use age and prior_convictions as features
    X = df[['age', 'prior_convictions']]
    y = df['risk_score_historical']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    model = RandomForestRegressor(n_estimators=100, random_state=42)
    model.fit(X_train, y_train)
    
    os.makedirs(os.path.dirname(model_path), exist_ok=True)
    joblib.dump(model, model_path)
    print(f"Model trained and saved to {model_path}")
    
    # Evaluate
    score = model.score(X_test, y_test)
    print(f"Model R^2 Score: {score:.2f}")

if __name__ == "__main__":
    from config import CONFIG
    train_risk_model(CONFIG["RAW_DATA"], os.path.join(CONFIG["MODELS_DIR"], "risk_rf_model.pkl"))
