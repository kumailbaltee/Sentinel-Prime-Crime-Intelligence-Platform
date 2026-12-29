from flask import Flask, jsonify, request
from flask_cors import CORS
import os
import json
import joblib
import pandas as pd
from config import CONFIG

app = Flask(__name__)
CORS(app)

# Load model
MODEL_PATH = os.path.join(CONFIG["MODELS_DIR"], "risk_rf_model.pkl")
model = None
if os.path.exists(MODEL_PATH):
    model = joblib.load(MODEL_PATH)

def get_data():
    if os.path.exists(CONFIG["RAW_DATA"]):
        with open(CONFIG["RAW_DATA"], 'r') as f:
            return json.load(f)
    return []

@app.route('/api/offenders', methods=['GET'])
def get_offenders():
    data = get_data()
    return jsonify(data)

@app.route('/api/offenders/<offender_id>', methods=['GET'])
def get_offender(offender_id):
    data = get_data()
    offender = next((o for o in data if o['offender_id'] == offender_id), None)
    if offender:
        return jsonify(offender)
    return jsonify({"error": "Offender not found"}), 404

@app.route('/api/offenders/<offender_id>/timeline', methods=['GET'])
def get_timeline(offender_id):
    data = get_data()
    offender = next((o for o in data if o['offender_id'] == offender_id), None)
    if offender:
        return jsonify(offender.get("activity_timeline", []))
    return jsonify({"error": "Offender not found"}), 404

@app.route('/api/predict-risk', methods=['POST'])
def predict_risk():
    if not model:
        return jsonify({"error": "Model not loaded"}), 500
    
    data = request.json
    age = data.get('age')
    priors = data.get('prior_convictions')
    
    if age is None or priors is None:
        return jsonify({"error": "Missing age or prior_convictions"}), 400
    
    input_df = pd.DataFrame([[age, priors]], columns=['age', 'prior_convictions'])
    prediction = model.predict(input_df)[0]
    
    return jsonify({
        "risk_score": round(float(prediction), 2),
        "status": "High" if prediction > CONFIG["HIGH_RISK_THRESHOLD"] else "Medium" if prediction > CONFIG["MEDIUM_RISK_THRESHOLD"] else "Low"
    })

@app.route('/api/watchlist', methods=['GET'])
def get_watchlist():
    data = get_data()
    watchlist = [o for o in data if o['risk_score_historical'] >= CONFIG["WATCHLIST_THRESHOLD"]]
    return jsonify(watchlist)

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy", "module": "Criminal Behavior Profiler"})

if __name__ == '__main__':
    app.run(port=5003, debug=True)
