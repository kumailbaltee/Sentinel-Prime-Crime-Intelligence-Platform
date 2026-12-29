# src/prediction/predict_risk.py
# Code #4: Crime Risk Prediction System (FIXED - No Unicode issues)

import pandas as pd
import numpy as np
import os
import joblib
import sys

# Add parent directory to path for imports
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

print("="*60)
print("CODE #4: CRIME RISK PREDICTION SYSTEM")
print("Module 2 - Crime Forecast Engine")
print("="*60)

# ============================================
# STEP 1: Load trained model and artifacts
# ============================================
print("\n[1] Loading trained model and artifacts...")

model_path = "models_saved/random_forest_model.pkl"
scaler_path = "models_saved/scaler.pkl"
feature_cols_path = "models_saved/feature_columns.pkl"
class_mapping_path = "models_saved/class_mapping.pkl"

# Check if all files exist
for path in [model_path, scaler_path, feature_cols_path, class_mapping_path]:
    if not os.path.exists(path):
        print(f"Error: {path} not found!")
        print("Please run train_random_forest.py first.")
        exit()

# Load all artifacts
model = joblib.load(model_path)
scaler = joblib.load(scaler_path)
feature_columns = joblib.load(feature_cols_path)
class_mapping = joblib.load(class_mapping_path)

print(f"Model loaded: Random Forest Classifier")
print(f"Scaler loaded")
print(f"{len(feature_columns)} feature columns loaded")
print(f"Class mapping: {class_mapping}")

# ============================================
# STEP 2: Define prediction function
# ============================================
print("\n[2] Creating prediction function...")

def predict_crime_risk(crime_data, model, scaler, feature_columns, class_mapping):
    """
    Predict crime risk for given location/time
    
    Parameters:
    crime_data: dict with required fields
    
    Returns:
    dict with risk_label, risk_category, confidence, probabilities
    """
    
    # Convert input to DataFrame
    input_df = pd.DataFrame([crime_data])
    
    # Ensure all required features are present
    for col in feature_columns:
        if col not in input_df.columns:
            input_df[col] = 0  # Default value for missing features
    
    # Select only required features in correct order
    input_df = input_df[feature_columns]
    
    # Scale features
    input_scaled = scaler.transform(input_df)
    
    # Get prediction and probabilities
    prediction = model.predict(input_scaled)[0]
    probabilities = model.predict_proba(input_scaled)[0]
    
    # Get risk category
    risk_category = class_mapping.get(prediction, "Unknown")
    
    # Get confidence (max probability)
    confidence = max(probabilities) * 100
    
    # Create probability dict for all classes
    prob_dict = {}
    for i, prob in enumerate(probabilities):
        prob_dict[class_mapping.get(i, f"Class_{i}")] = round(prob * 100, 2)
    
    return {
        'risk_label': int(prediction),
        'risk_category': risk_category,
        'confidence': round(confidence, 2),
        'probabilities': prob_dict
    }

print("Prediction function created")

# ============================================
# STEP 3: Test with sample inputs
# ============================================
print("\n[3] Testing with sample crime scenarios...")

# Sample 1: High risk scenario (Night, weekend, high previous crimes)
sample_high_risk = {
    'crime_severity': 8,
    'year': 2024,
    'month': 7,
    'day': 15,
    'hour': 23,
    'minute': 30,
    'day_of_week': 5,
    'is_weekend': 1,
    'is_night': 1,
    'is_summer': 1,
    'is_winter': 0,
    'is_ramadan_season': 0,
    'population_density': 200,
    'previous_crime_count_30d': 10,
    'weekend_night': 1,
    'holiday_night': 0,
    'summer_weekend': 1
}

# Sample 2: Low risk scenario (Daytime, weekday, low previous crimes)
sample_low_risk = {
    'crime_severity': 3,
    'year': 2024,
    'month': 3,
    'day': 10,
    'hour': 10,
    'minute': 0,
    'day_of_week': 2,
    'is_weekend': 0,
    'is_night': 0,
    'is_summer': 0,
    'is_winter': 0,
    'is_ramadan_season': 1,
    'population_density': 50,
    'previous_crime_count_30d': 0,
    'weekend_night': 0,
    'holiday_night': 0,
    'summer_weekend': 0
}

# Sample 3: Medium risk scenario
sample_medium_risk = {
    'crime_severity': 5,
    'year': 2024,
    'month': 10,
    'day': 20,
    'hour': 19,
    'minute': 0,
    'day_of_week': 3,
    'is_weekend': 0,
    'is_night': 0,
    'is_summer': 0,
    'is_winter': 0,
    'is_ramadan_season': 0,
    'population_density': 120,
    'previous_crime_count_30d': 3,
    'weekend_night': 0,
    'holiday_night': 0,
    'summer_weekend': 0
}

print("\nSample 1: HIGH RISK SCENARIO (Night + Weekend + High crime area)")
result1 = predict_crime_risk(sample_high_risk, model, scaler, feature_columns, class_mapping)
print(f"   Risk Category: {result1['risk_category']}")
print(f"   Confidence: {result1['confidence']}%")
print(f"   Probabilities: {result1['probabilities']}")

print("\nSample 2: LOW RISK SCENARIO (Daytime + Weekday + Safe area)")
result2 = predict_crime_risk(sample_low_risk, model, scaler, feature_columns, class_mapping)
print(f"   Risk Category: {result2['risk_category']}")
print(f"   Confidence: {result2['confidence']}%")
print(f"   Probabilities: {result2['probabilities']}")

print("\nSample 3: MEDIUM RISK SCENARIO (Evening + Moderate area)")
result3 = predict_crime_risk(sample_medium_risk, model, scaler, feature_columns, class_mapping)
print(f"   Risk Category: {result3['risk_category']}")
print(f"   Confidence: {result3['confidence']}%")
print(f"   Probabilities: {result3['probabilities']}")

# ============================================
# STEP 4: Batch prediction function
# ============================================
print("\n[4] Creating batch prediction function...")

def batch_predict_crime_risk(dataframe, model, scaler, feature_columns, class_mapping):
    """
    Predict crime risk for multiple records
    """
    
    df_copy = dataframe.copy()
    
    # Ensure all required features are present
    for col in feature_columns:
        if col not in df_copy.columns:
            df_copy[col] = 0
    
    # Select features in correct order
    X = df_copy[feature_columns]
    
    # Handle missing values
    X = X.fillna(0)
    
    # Scale features
    X_scaled = scaler.transform(X)
    
    # Make predictions
    predictions = model.predict(X_scaled)
    probabilities = model.predict_proba(X_scaled)
    
    # Add predictions to dataframe
    df_copy['predicted_risk_label'] = predictions
    df_copy['predicted_risk_category'] = [class_mapping.get(p, "Unknown") for p in predictions]
    df_copy['prediction_confidence'] = [max(probs) * 100 for probs in probabilities]
    
    return df_copy

print("Batch prediction function created")

# ============================================
# STEP 5: Test batch prediction on actual data
# ============================================
print("\n[5] Testing batch prediction on actual crime data...")

if os.path.exists("data/processed/feature_engineered_data.csv"):
    test_df = pd.read_csv("data/processed/feature_engineered_data.csv")
    test_df = test_df.head(100)
    
    result_df = batch_predict_crime_risk(test_df, model, scaler, feature_columns, class_mapping)
    
    print(f"Batch predictions completed for {len(result_df)} records")
    
    print("\nSample predictions (first 5 records):")
    display_cols = [col for col in ['hour', 'day_of_week', 'is_night', 'population_density', 
                                     'predicted_risk_category', 'prediction_confidence'] 
                    if col in result_df.columns]
    print(result_df[display_cols].head().to_string())
    
    output_path = "data/outputs/predictions.csv"
    os.makedirs("data/outputs", exist_ok=True)
    result_df.to_csv(output_path, index=False)
    print(f"\nPredictions saved to: {output_path}")
else:
    print("No feature-engineered data found for batch test")

# ============================================
# STEP 6: Create prediction utility (without emojis)
# ============================================
print("\n[6] Creating reusable prediction utility...")

# Simple prediction utility
with open("src/prediction/prediction_utils.py", "w", encoding='utf-8') as f:
    f.write('''# prediction_utils.py - Reusable prediction functions

import pandas as pd
import joblib
import os

class CrimeRiskPredictor:
    def __init__(self, model_path="models_saved/random_forest_model.pkl",
                 scaler_path="models_saved/scaler.pkl",
                 feature_cols_path="models_saved/feature_columns.pkl",
                 class_mapping_path="models_saved/class_mapping.pkl"):
        
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model not found: {model_path}")
        
        self.model = joblib.load(model_path)
        self.scaler = joblib.load(scaler_path)
        self.feature_columns = joblib.load(feature_cols_path)
        self.class_mapping = joblib.load(class_mapping_path)
    
    def predict_single(self, crime_data):
        input_df = pd.DataFrame([crime_data])
        
        for col in self.feature_columns:
            if col not in input_df.columns:
                input_df[col] = 0
        
        input_df = input_df[self.feature_columns]
        input_scaled = self.scaler.transform(input_df)
        
        prediction = self.model.predict(input_scaled)[0]
        probabilities = self.model.predict_proba(input_scaled)[0]
        risk_category = self.class_mapping.get(prediction, "Unknown")
        confidence = max(probabilities) * 100
        
        return {
            'risk_label': int(prediction),
            'risk_category': risk_category,
            'confidence': round(confidence, 2),
            'probabilities': {self.class_mapping.get(i, f"Class_{i}"): round(prob * 100, 2) 
                            for i, prob in enumerate(probabilities)}
        }
    
    def predict_batch(self, dataframe):
        df_copy = dataframe.copy()
        
        for col in self.feature_columns:
            if col not in df_copy.columns:
                df_copy[col] = 0
        
        X = df_copy[self.feature_columns].fillna(0)
        X_scaled = self.scaler.transform(X)
        
        predictions = self.model.predict(X_scaled)
        probabilities = self.model.predict_proba(X_scaled)
        
        df_copy['predicted_risk_label'] = predictions
        df_copy['predicted_risk_category'] = [self.class_mapping.get(p, "Unknown") for p in predictions]
        df_copy['prediction_confidence'] = [max(probs) * 100 for probs in probabilities]
        
        return df_copy

print("CrimeRiskPredictor class ready for import")
''')

print("Prediction utility saved to: src/prediction/prediction_utils.py")

# ============================================
# FINAL SUMMARY
# ============================================
print("\n" + "="*60)
print("CODE #4 COMPLETE!")
print("="*60)
print("\nPrediction System Summary:")
print("   Single prediction function ready")
print("   Batch prediction function ready")
print("   Tested with 3 sample scenarios")
if 'result_df' in locals():
    print(f"   Batch test on {len(result_df)} records")
print("\nSaved Files:")
print("   - src/prediction/prediction_utils.py")
print("   - data/outputs/predictions.csv")
print("\nNext code will be: hotspot_detection.py (Crime heatmap generator)")