import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import precision_score, recall_score, accuracy_score, f1_score
import joblib
import json
import os

def train_model():
    data_path = os.path.join(os.path.dirname(__file__), 'crime_data.csv')
    if not os.path.exists(data_path):
        from generate_data import generate_crime_data
        generate_crime_data()
        
    df = pd.read_csv(data_path)
    
    # Feature engineering
    encoders = {}
    categorical_cols = ['district', 'crime_type', 'time_of_day', 'day_of_week']
    
    for col in categorical_cols:
        le = LabelEncoder()
        df[col] = le.fit_transform(df[col].astype(str))
        encoders[col] = le
        
    features = ['district', 'crime_type', 'time_of_day', 'day_of_week', 'month', 'latitude', 'longitude']
    X = df[features]
    y = df['crime_occurred']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    # Train models
    print("Training Random Forest...")
    rf_model = RandomForestClassifier(n_estimators=100, random_state=42)
    rf_model.fit(X_train, y_train)
    
    print("Training Logistic Regression...")
    lr_model = LogisticRegression(max_iter=1000, random_state=42)
    lr_model.fit(X_train, y_train)
    
    # Evaluate
    def evaluate(model, X_test, y_test, name):
        y_pred = model.predict(X_test)
        metrics = {
            'accuracy': float(accuracy_score(y_test, y_pred)),
            'precision': float(precision_score(y_test, y_pred, zero_division=0)),
            'recall': float(recall_score(y_test, y_pred, zero_division=0)),
            'f1_score': float(f1_score(y_test, y_pred, zero_division=0))
        }
        print(f"\n{name} Metrics:")
        for k, v in metrics.items():
            print(f"  {k}: {v:.4f}")
        return metrics

    rf_metrics = evaluate(rf_model, X_test, y_test, "Random Forest")
    lr_metrics = evaluate(lr_model, X_test, y_test, "Logistic Regression")
    
    # Random Forest is typically better for this, we'll save it
    best_model = rf_model
    best_metrics = rf_metrics
    
    # Save outputs
    dir_name = os.path.dirname(__file__)
    
    joblib.dump(best_model, os.path.join(dir_name, 'model.pkl'))
    joblib.dump(encoders, os.path.join(dir_name, 'encoders.pkl'))
    
    with open(os.path.join(dir_name, 'metrics.json'), 'w') as f:
        json.dump(best_metrics, f, indent=4)
        
    print("\nSaved model.pkl, encoders.pkl, and metrics.json")

if __name__ == "__main__":
    train_model()