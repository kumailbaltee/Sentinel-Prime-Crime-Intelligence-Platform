# src/api/flask_app.py
# Code #6: Flask API for Crime Risk Prediction

import sys
import os
import json

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from flask import Flask, request, jsonify
from flask_cors import CORS
import pandas as pd
import numpy as np
import joblib
import jwt
from functools import wraps
from alert_system import generate_alert, get_recent_alerts

print("="*60)
print("CODE #6: FLASK API FOR CRIME PREDICTION")
print("Module 2 - Crime Forecast Engine")
print("="*60)

# ============================================
# STEP 1: Initialize Flask app
# ============================================
app = Flask(__name__)
CORS(app)  # Enable CORS for frontend access

print("\n[1] Flask app initialized with CORS enabled")

# ============================================
# JWT Configuration for linking with Module 1 (Node.js)
# ============================================
# IMPORTANT: This secret key MUST match the one used in your friend's Node.js backend
JWT_SECRET = os.environ.get('JWT_SECRET')
if not JWT_SECRET:
    raise RuntimeError('JWT_SECRET must be set in the environment (same value as the API server).')

def token_required(f):
    """Decorator to verify JWT token from Module 1 (Node.js)"""
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        # Check if token is in headers (Authorization: Bearer <token>)
        if 'Authorization' in request.headers:
            auth_header = request.headers['Authorization']
            if auth_header.startswith('Bearer '):
                token = auth_header.split(' ')[1]
            else:
                token = auth_header
                
        if not token:
            return jsonify({'success': False, 'error': 'Token is missing! Unauthorized access. Please login via Module 1.'}), 401
            
        try:
            # Decode token (Verify with Node.js secret)
            # Default algorithm is usually HS256 for standard JWTs
            data = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            # You can also access data['role'] here if you want Role-Based Access Control (RBAC) in Python too
        except jwt.ExpiredSignatureError:
            return jsonify({'success': False, 'error': 'Token has expired! Please login again.'}), 401
        except jwt.InvalidTokenError:
            return jsonify({'success': False, 'error': 'Token is invalid!'}), 401
            
        return f(*args, **kwargs)
    return decorated

# ============================================
# STEP 2: Load model and artifacts
# ============================================
print("\n[2] Loading trained model and artifacts...")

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
print(f"Features expected: {len(feature_columns)}")
print(f"Classes: {class_mapping}")

# ============================================
# STEP 3: Define prediction function
# ============================================
def predict_risk(crime_data):
    """Predict crime risk from input data"""
    
    # Convert to DataFrame
    input_df = pd.DataFrame([crime_data])
    
    # Ensure all required features are present
    for col in feature_columns:
        if col not in input_df.columns:
            input_df[col] = 0
    
    # Select only required features
    input_df = input_df[feature_columns]
    
    # Fill missing values
    input_df = input_df.fillna(0)
    
    # Scale features
    input_scaled = scaler.transform(input_df)
    
    # Get prediction
    prediction = model.predict(input_scaled)[0]
    probabilities = model.predict_proba(input_scaled)[0]
    
    # Get risk category
    risk_category = class_mapping.get(prediction, "Unknown")
    
    # Get confidence
    confidence = max(probabilities) * 100
    
    # Create probability dict
    prob_dict = {}
    for i, prob in enumerate(probabilities):
        prob_dict[class_mapping.get(i, f"Class_{i}")] = round(prob * 100, 2)
    
    return {
        'risk_label': int(prediction),
        'risk_category': risk_category,
        'confidence': round(confidence, 2),
        'probabilities': prob_dict
    }

print("\n[3] Prediction function ready")

# ============================================
# STEP 4: Define API endpoints
# ============================================

@app.route('/', methods=['GET'])
def home():
    """Home endpoint - API status"""
    return jsonify({
        'status': 'active',
        'module': 'Crime Forecast Engine - Module 2',
        'model': 'Random Forest Classifier',
        'accuracy': '99.13%',
        'endpoints': {
            '/predict': 'POST - Predict crime risk (send JSON)',
            '/predict_batch': 'POST - Predict risk for multiple records',
            '/health': 'GET - Check API health',
            '/features': 'GET - Get required features list',
            '/alerts': 'GET - Get recent automated risk alerts',
            '/heatmap-data': 'GET - Get crime hotspots for Leaflet'
        }
    })

@app.route('/heatmap-data', methods=['GET'])
def get_heatmap_data():
    """Fetch crime hotspots for Leaflet heatmap"""
    try:
        df = pd.read_csv('data/outputs/predictions.csv')
        # Return only lat, lon and risk level
        data = df[['latitude', 'longitude', 'risk_score', 'risk_category']].to_dict(orient='records')
        return jsonify({
            'success': True,
            'count': len(data),
            'data': data
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/alerts', methods=['GET'])
@token_required
def get_alerts():
    """Dashboard endpoint: Fetch recent automated risk alerts"""
    recent_alerts = get_recent_alerts()
    return jsonify({
        'success': True,
        'count': len(recent_alerts),
        'alerts': recent_alerts
    })

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'model_loaded': True,
        'features_count': len(feature_columns)
    })

@app.route('/features', methods=['GET'])
def get_features():
    """Get list of required features"""
    return jsonify({
        'required_features': feature_columns,
        'total_features': len(feature_columns),
        'example_input': {
            'crime_severity': 5,
            'hour': 22,
            'day_of_week': 5,
            'is_weekend': 1,
            'is_night': 1,
            'population_density': 150,
            'previous_crime_count_30d': 5,
            'month': 7,
            'is_summer': 1
        }
    })

@app.route('/predict', methods=['POST'])
@token_required
def predict():
    """Predict crime risk from input JSON"""
    try:
        # Get JSON data from request
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        # Make prediction
        result = predict_risk(data)
        
        # Check and generate alert if High/Critical risk
        alert_generated = generate_alert(result, data)
        
        # Generate Patrol Recommendation
        patrol_advice = "Normal patrol routine recommended."
        if result['risk_category'] == 'Critical':
            patrol_advice = f"IMMEDIATE ACTION: Deploy 3 rapid response units to {data.get('city', 'this area')} for high-intensity surveillance."
        elif result['risk_category'] == 'High':
            patrol_advice = f"WARNING: Deploy 2 units for increased patrolling between {data.get('hour', 20)}:00 and {int(data.get('hour', 20))+2}:00."
        elif result['risk_category'] == 'Medium':
            patrol_advice = "Monitor area closely with existing patrol units."

        # Return prediction
        response_data = {
            'success': True,
            'prediction': result,
            'input_received': data,
            'patrol_recommendation': patrol_advice
        }
        
        if alert_generated:
            response_data['alert_triggered'] = True
            response_data['alert_details'] = alert_generated
            
        return jsonify(response_data)
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/predict_batch', methods=['POST'])
@token_required
def predict_batch():
    """Predict crime risk for multiple records"""
    try:
        data = request.get_json()
        
        if not data or 'records' not in data:
            return jsonify({'error': 'Please provide {"records": [...]}'}), 400
        
        records = data['records']
        results = []
        alerts_triggered = []
        
        for record in records:
            result = predict_risk(record)
            results.append(result)
            
            # Check for alerts
            alert = generate_alert(result, record)
            if alert:
                alerts_triggered.append(alert)
        
        return jsonify({
            'success': True,
            'predictions': results,
            'alerts_generated': len(alerts_triggered),
            'count': len(results)
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

# ============================================
# STEP 5: Test API locally
# ============================================
def test_api():
    """Test the API with sample data"""
    print("\n" + "="*50)
    print("TESTING API ENDPOINTS")
    print("="*50)
    
    # Test sample
    sample_input = {
        'crime_severity': 7,
        'hour': 23,
        'day_of_week': 6,
        'is_weekend': 1,
        'is_night': 1,
        'population_density': 200,
        'previous_crime_count_30d': 8,
        'month': 7,
        'is_summer': 1,
        'is_winter': 0,
        'year': 2024,
        'day': 15,
        'minute': 30,
        'is_ramadan_season': 0,
        'weekend_night': 1,
        'holiday_night': 0,
        'summer_weekend': 1
    }
    
    print("\nSample Input:")
    print(json.dumps(sample_input, indent=2))
    
    result = predict_risk(sample_input)
    print("\nPrediction Result:")
    print(json.dumps(result, indent=2))
    
    print("\n" + "="*50)
    print("API TEST COMPLETE")
    print("="*50)

# ============================================
# STEP 6: Run the app
# ============================================
if __name__ == '__main__':
    print("\n" + "="*60)
    print("STARTING FLASK API SERVER")
    print("="*60)
    
    # Run test first
    test_api()
    
    print("\n" + "="*60)
    print("API SERVER READY!")
    print("="*60)
    print("\nAccess endpoints:")
    print(f"   http://127.0.0.1:5001/          - API Info")
    print(f"   http://127.0.0.1:5001/health    - Health Check")
    print(f"   http://127.0.0.1:5001/features  - Required Features")
    print(f"   http://127.0.0.1:5001/predict   - POST Request (JSON)")
    print(f"   http://127.0.0.1:5001/alerts    - GET Recent Alerts")
    print("\nPress Ctrl+C to stop the server")
    print("="*60)
    
    # Run Flask app
    app.run(host='0.0.0.0', port=5001, debug=True)