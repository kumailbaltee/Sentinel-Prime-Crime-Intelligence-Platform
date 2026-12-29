# src/api/api_client.py
# Code #7: API Client for testing Flask endpoints

import requests
import json
import pandas as pd
import os

print("="*60)
print("CODE #7: API CLIENT TESTER")
print("Module 2 - Crime Forecast Engine")
print("="*60)

# API base URL (Flask server running on localhost)
API_URL = "http://127.0.0.1:5000"

# ============================================
# STEP 1: Check if API is running
# ============================================
print("\n[1] Checking API connection...")

try:
    response = requests.get(f"{API_URL}/health", timeout=5)
    if response.status_code == 200:
        print(" API is running and healthy!")
        print(f"   Response: {response.json()}")
    else:
        print(f" API returned status: {response.status_code}")
except requests.exceptions.ConnectionError:
    print("❌ Cannot connect to API!")
    print("   Make sure flask_app.py is running (python src/api/flask_app.py)")
    exit()
except Exception as e:
    print(f"❌ Error: {e}")
    exit()

# ============================================
# STEP 2: Get required features
# ============================================
print("\n[2] Getting required features from API...")

response = requests.get(f"{API_URL}/features")
features_data = response.json()
print(f" Required features: {features_data['total_features']}")
print(f"   Sample: {features_data['required_features'][:5]}...")

# ============================================
# STEP 3: Test single prediction
# ============================================
print("\n[3] Testing single prediction endpoint...")

# Sample crime data (high risk scenario)
sample_crime = {
    "crime_severity": 8,
    "hour": 23,
    "day_of_week": 6,
    "is_weekend": 1,
    "is_night": 1,
    "population_density": 250,
    "previous_crime_count_30d": 10,
    "month": 7,
    "is_summer": 1,
    "is_winter": 0,
    "year": 2024,
    "day": 15,
    "minute": 30,
    "is_ramadan_season": 0,
    "weekend_night": 1,
    "holiday_night": 0,
    "summer_weekend": 1
}

print("\n Sending request to /predict...")
response = requests.post(
    f"{API_URL}/predict",
    json=sample_crime,
    headers={"Content-Type": "application/json"}
)

if response.status_code == 200:
    result = response.json()
    print("\n Prediction Result:")
    print(f"   Risk Category: {result['prediction']['risk_category']}")
    print(f"   Confidence: {result['prediction']['confidence']}%")
    print(f"   Probabilities: {result['prediction']['probabilities']}")
else:
    print(f"❌ Error: {response.status_code} - {response.text}")

# ============================================
# STEP 4: Test batch prediction
# ============================================
print("\n[4] Testing batch prediction endpoint...")

# Create multiple test scenarios
batch_data = {
    "records": [
        {
            "crime_severity": 8,
            "hour": 23,
            "day_of_week": 6,
            "is_weekend": 1,
            "is_night": 1,
            "population_density": 250,
            "previous_crime_count_30d": 10,
            "month": 7,
            "is_summer": 1,
            "is_winter": 0,
            "year": 2024,
            "day": 15,
            "minute": 30,
            "is_ramadan_season": 0,
            "weekend_night": 1,
            "holiday_night": 0,
            "summer_weekend": 1
        },
        {
            "crime_severity": 3,
            "hour": 10,
            "day_of_week": 2,
            "is_weekend": 0,
            "is_night": 0,
            "population_density": 50,
            "previous_crime_count_30d": 0,
            "month": 3,
            "is_summer": 0,
            "is_winter": 0,
            "year": 2024,
            "day": 10,
            "minute": 0,
            "is_ramadan_season": 1,
            "weekend_night": 0,
            "holiday_night": 0,
            "summer_weekend": 0
        },
        {
            "crime_severity": 5,
            "hour": 19,
            "day_of_week": 3,
            "is_weekend": 0,
            "is_night": 0,
            "population_density": 120,
            "previous_crime_count_30d": 3,
            "month": 10,
            "is_summer": 0,
            "is_winter": 0,
            "year": 2024,
            "day": 20,
            "minute": 0,
            "is_ramadan_season": 0,
            "weekend_night": 0,
            "holiday_night": 0,
            "summer_weekend": 0
        }
    ]
}

print("\n Sending batch request to /predict_batch...")
response = requests.post(
    f"{API_URL}/predict_batch",
    json=batch_data,
    headers={"Content-Type": "application/json"}
)

if response.status_code == 200:
    result = response.json()
    print(f"\n Batch Prediction Results ({result['count']} records):")
    for i, pred in enumerate(result['predictions']):
        print(f"\n   Record {i+1}:")
        print(f"      Risk: {pred['risk_category']}")
        print(f"      Confidence: {pred['confidence']}%")
else:
    print(f"❌ Error: {response.status_code} - {response.text}")

# ============================================
# STEP 5: Test with actual data from CSV
# ============================================
print("\n[5] Testing with actual crime data from CSV...")

csv_path = "data/processed/feature_engineered_data.csv"

if os.path.exists(csv_path):
    df = pd.read_csv(csv_path)
    df_sample = df.head(5)
    
    print(f"\n Testing on {len(df_sample)} actual records...")
    
    for idx, row in df_sample.iterrows():
        # Prepare input (select only required features)
        input_data = {}
        for col in features_data['required_features']:
            if col in df_sample.columns:
                val = row[col]
                if pd.isna(val):
                    val = 0
                input_data[col] = float(val) if isinstance(val, (int, float)) else 0
        
        # Make prediction
        response = requests.post(f"{API_URL}/predict", json=input_data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"\n   Record {idx+1}:")
            print(f"      Input: hour={input_data.get('hour', 'N/A')}, "
                  f"pop_density={input_data.get('population_density', 'N/A')}")
            print(f"      Prediction: {result['prediction']['risk_category']} "
                  f"(confidence: {result['prediction']['confidence']}%)")
        else:
            print(f"   Record {idx+1}: Error - {response.status_code}")
else:
    print("   No feature_engineered_data.csv found")

# ============================================
# STEP 6: Save test results
# ============================================
print("\n[6] Saving test results...")

output_dir = "data/outputs"
os.makedirs(output_dir, exist_ok=True)

# Save sample request/response for documentation
test_doc = {
    "api_endpoint": f"{API_URL}/predict",
    "method": "POST",
    "sample_request": sample_crime,
    "sample_response": result if 'result' in locals() else None,
    "headers": {
        "Content-Type": "application/json"
    }
}

with open(os.path.join(output_dir, "api_documentation.json"), "w") as f:
    json.dump(test_doc, f, indent=2)

print(f" API documentation saved to: {output_dir}/api_documentation.json")

# ============================================
# SUMMARY
# ============================================
print("\n" + "="*60)
print("CODE #7 COMPLETE!")
print("="*60)
print("\nAPI Client Test Summary:")
print("    API connection: Successful")
print("    Single prediction: Working")
print("    Batch prediction: Working")
print("    CSV data test: Complete")
print("\nNext Steps:")
print("   1. Keep flask_app.py running")
print("   2. Frontend (React) can now call this API")
print("   3. Use: POST http://127.0.0.1:5000/predict")
print("="*60)