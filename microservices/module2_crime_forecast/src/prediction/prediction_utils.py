# prediction_utils.py - Reusable prediction functions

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
