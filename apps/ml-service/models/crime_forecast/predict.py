import joblib
import pandas as pd
import numpy as np
import os
from datetime import datetime

model = None
encoders = None

crime_types_list = ['Theft', 'Assault', 'Robbery', 'Cybercrime', 'Vehicle Theft', 'Kidnapping', 'Fraud', 'Murder']

# 10 districts/areas so get_hotspots() always returns exactly 10
districts_data = {
    'Lahore':     {'lat': 31.5204, 'lng': 74.3587},
    'Karachi':    {'lat': 24.8607, 'lng': 67.0011},
    'Rawalpindi': {'lat': 33.5651, 'lng': 73.0169},
    'Islamabad':  {'lat': 33.6844, 'lng': 73.0479},
    'Faisalabad': {'lat': 31.4504, 'lng': 73.1350},
    'Peshawar':   {'lat': 34.0151, 'lng': 71.5249},
    'Quetta':     {'lat': 30.1798, 'lng': 66.9750},
    'Multan':     {'lat': 30.1575, 'lng': 71.5249},
    'Gulberg':    {'lat': 31.5100, 'lng': 74.3436},  # dense Lahore sub-district
    'Saddar':     {'lat': 24.8500, 'lng': 67.0100},  # dense Karachi sub-district
}

# Gulberg/Saddar use their parent district's encoder label (trained on 8 districts only)
district_alias = {
    'Gulberg': 'Lahore',
    'Saddar':  'Karachi',
}


def load_model():
    global model, encoders
    if model is None or encoders is None:
        dir_name = os.path.dirname(__file__)
        model_path    = os.path.join(dir_name, 'model.pkl')
        encoders_path = os.path.join(dir_name, 'encoders.pkl')

        if not os.path.exists(model_path) or not os.path.exists(encoders_path):
            raise FileNotFoundError("Model files not found. Please run train.py first.")

        model    = joblib.load(model_path)
        encoders = joblib.load(encoders_path)


def get_risk_level(score):
    if score >= 0.75:
        return "Critical"
    elif score >= 0.50:
        return "High"
    elif score >= 0.25:
        return "Medium"
    else:
        return "Low"


def predict_risk(district, date_str, time_of_day):
    load_model()

    date_obj    = datetime.strptime(date_str, '%Y-%m-%d')
    day_of_week = date_obj.strftime('%A')
    month       = date_obj.month

    # Resolve alias for encoding (Gulberg -> Lahore, Saddar -> Karachi)
    encoding_district = district_alias.get(district, district)

    coords = districts_data.get(district, districts_data['Islamabad'])
    lat    = coords['lat']
    lng    = coords['lng']

    crime_probs = {}
    max_prob    = 0.0

    for c_type in crime_types_list:
        try:
            d_enc = (encoders['district'].transform([encoding_district])[0]
                     if encoding_district in encoders['district'].classes_ else 0)
            c_enc = (encoders['crime_type'].transform([c_type])[0]
                     if c_type in encoders['crime_type'].classes_ else 0)
            t_enc = (encoders['time_of_day'].transform([time_of_day])[0]
                     if time_of_day in encoders['time_of_day'].classes_ else 0)
            w_enc = (encoders['day_of_week'].transform([day_of_week])[0]
                     if day_of_week in encoders['day_of_week'].classes_ else 0)

            features = pd.DataFrame([{
                'district':    d_enc,
                'crime_type':  c_enc,
                'time_of_day': t_enc,
                'day_of_week': w_enc,
                'month':       month,
                'latitude':    lat,
                'longitude':   lng
            }])

            prob = float(model.predict_proba(features)[0][1])
            crime_probs[c_type] = round(prob, 4)

            if prob > max_prob:
                max_prob = prob

        except Exception:
            crime_probs[c_type] = 0.10

    # Overall risk: slightly boosted max probability, capped at 0.99
    risk_score = round(min(max_prob * 1.15, 0.99), 4)

    sorted_probs = dict(
        sorted(crime_probs.items(), key=lambda x: x[1], reverse=True)
    )

    confidence = round(float(np.mean([max(p, 1 - p) for p in crime_probs.values()])), 4)

    return {
        "risk_score":               risk_score,
        "risk_level":               get_risk_level(risk_score),
        "confidence":               confidence,
        "crime_type_probabilities": sorted_probs,
    }


def get_hotspots():
    """Returns exactly 10 hotspots sorted by descending risk score."""
    load_model()
    today_str   = datetime.now().strftime('%Y-%m-%d')
    time_of_day = "Night"   # worst-case scenario time for hotspot ranking

    hotspots = []
    for district, coords in districts_data.items():
        prediction     = predict_risk(district, today_str, time_of_day)
        dominant_crime = list(prediction['crime_type_probabilities'].keys())[0]

        hotspots.append({
            "district":            district,
            "risk_score":          prediction['risk_score'],
            "latitude":            coords['lat'],
            "longitude":           coords['lng'],
            "dominant_crime_type": dominant_crime,
        })

    hotspots.sort(key=lambda x: x['risk_score'], reverse=True)
    return hotspots[:10]   # exactly 10