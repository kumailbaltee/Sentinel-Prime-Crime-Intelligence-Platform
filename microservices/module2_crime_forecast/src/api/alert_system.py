# src/api/alert_system.py
import os
import json
from datetime import datetime

ALERTS_FILE = "data/outputs/active_alerts.json"

def generate_alert(prediction_result, input_data):
    """Generate an alert if risk is High or Critical"""
    risk_category = prediction_result.get('risk_category', 'Unknown')
    
    if risk_category in ['High', 'Critical']:
        alert = {
            'id': datetime.now().strftime("%Y%m%d%H%M%S%f"),
            'timestamp': datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            'level': risk_category,
            'confidence': prediction_result.get('confidence', 0),
            'message': f"AUTOMATED ALERT: {risk_category} risk detected!",
            'details': {
                'city': input_data.get('city', 'Unknown Area'),
                'severity_input': input_data.get('crime_severity', 'N/A'),
                'hour': input_data.get('hour', 'N/A')
            }
        }
        
        # Save to file
        os.makedirs(os.path.dirname(ALERTS_FILE), exist_ok=True)
        
        alerts = []
        if os.path.exists(ALERTS_FILE):
            try:
                with open(ALERTS_FILE, 'r') as f:
                    alerts = json.load(f)
            except:
                pass
                
        alerts.insert(0, alert) # Add to beginning
        # Keep only latest 50 alerts
        alerts = alerts[:50]
        
        with open(ALERTS_FILE, 'w') as f:
            json.dump(alerts, f, indent=4)
            
        return alert
    return None

def get_recent_alerts():
    """Fetch recent automated alerts for the dashboard"""
    if os.path.exists(ALERTS_FILE):
        try:
            with open(ALERTS_FILE, 'r') as f:
                return json.load(f)
        except:
            return []
    return []
