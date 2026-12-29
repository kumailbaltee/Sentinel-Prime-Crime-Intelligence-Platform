import pandas as pd
import json
import os
import joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import precision_score, recall_score, accuracy_score, f1_score

def train_model():
    dir_name = os.path.dirname(__file__)
    data_path = os.path.join(dir_name, 'offender_data.csv')
    
    if not os.path.exists(data_path):
        from models.behavior_profiler.generate_data import generate_profiler_data
        generate_profiler_data()
        
    df = pd.read_csv(data_path)
    
    # Feature engineering
    le_gender = LabelEncoder()
    df['gender_encoded'] = le_gender.fit_transform(df['gender'])
    
    features = [
        'age', 'gender_encoded', 'prior_offenses', 'time_between_offenses_days',
        'sentence_served_months', 'has_gang_affiliation', 'drug_related', 'violence_history'
    ]
    
    X = df[features]
    y = df['reoffended']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    
    clf = RandomForestClassifier(n_estimators=100, random_state=42)
    clf.fit(X_train, y_train)
    
    y_pred = clf.predict(X_test)
    
    metrics = {
        'accuracy': float(accuracy_score(y_test, y_pred)),
        'precision': float(precision_score(y_test, y_pred, zero_division=0)),
        'recall': float(recall_score(y_test, y_pred, zero_division=0)),
        'f1': float(f1_score(y_test, y_pred, zero_division=0))
    }
    
    joblib.dump(clf, os.path.join(dir_name, 'profiler_model.pkl'))
    joblib.dump({'gender': le_gender}, os.path.join(dir_name, 'profiler_encoders.pkl'))
    
    with open(os.path.join(dir_name, 'profiler_metrics.json'), 'w') as f:
        json.dump(metrics, f, indent=4)
        
    print("Saved profiler_model.pkl, profiler_encoders.pkl, and profiler_metrics.json")
    return clf

if __name__ == '__main__':
    train_model()
