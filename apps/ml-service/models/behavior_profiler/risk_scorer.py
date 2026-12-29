import os
import joblib
import pandas as pd

_model = None
_encoders = None

def load_profiler():
    global _model, _encoders
    if _model is None or _encoders is None:
        dir_name = os.path.dirname(__file__)
        model_path = os.path.join(dir_name, 'profiler_model.pkl')
        enc_path = os.path.join(dir_name, 'profiler_encoders.pkl')
        
        if not os.path.exists(model_path) or not os.path.exists(enc_path):
            raise FileNotFoundError("Profiler model or encoders not found. Run train.py first.")
            
        _model = joblib.load(model_path)
        _encoders = joblib.load(enc_path)

def score_risk(offender_data):
    load_profiler()
    
    age = int(offender_data.get('age', 30))
    gender = offender_data.get('gender', 'Male')
    if gender not in _encoders['gender'].classes_:
        gender = 'Male'
    gender_encoded = int(_encoders['gender'].transform([gender])[0])
    
    prior_offenses = int(offender_data.get('prior_offenses', 0))
    time_between = int(offender_data.get('time_between_offenses_days', 0))
    sentence_served = int(offender_data.get('sentence_served_months', 0))
    has_gang = int(offender_data.get('has_gang_affiliation', 0))
    drug_related = int(offender_data.get('drug_related', 0))
    violence_history = int(offender_data.get('violence_history', 0))
    
    features = pd.DataFrame([{
        'age': age,
        'gender_encoded': gender_encoded,
        'prior_offenses': prior_offenses,
        'time_between_offenses_days': time_between,
        'sentence_served_months': sentence_served,
        'has_gang_affiliation': has_gang,
        'drug_related': drug_related,
        'violence_history': violence_history
    }])
    
    proba = _model.predict_proba(features)[0]
    reoffend_prob = float(proba[1]) # probability of class 1 (reoffend)
    
    # Scale to 0-100
    risk_score = int(reoffend_prob * 100)
    
    if risk_score <= 25:
        category = "Low"
    elif risk_score <= 50:
        category = "Medium"
    elif risk_score <= 75:
        category = "High"
    else:
        category = "Critical"
        
    factors = []
    if prior_offenses > 3:
        factors.append({"factor": "prior_offenses", "impact": "high", "value": prior_offenses})
    elif prior_offenses > 0:
        factors.append({"factor": "prior_offenses", "impact": "medium", "value": prior_offenses})
        
    if has_gang == 1:
        factors.append({"factor": "gang_affiliation", "impact": "high", "value": True})
        
    if violence_history == 1:
        factors.append({"factor": "violence_history", "impact": "high", "value": True})
        
    if age < 25:
        factors.append({"factor": "young_age", "impact": "medium", "value": age})
        
    if drug_related == 1:
        factors.append({"factor": "drug_related", "impact": "medium", "value": True})
        
    return {
        "risk_score": risk_score,
        "risk_category": category,
        "contributing_factors": factors,
        "reoffend_probability": round(reoffend_prob, 4)
    }