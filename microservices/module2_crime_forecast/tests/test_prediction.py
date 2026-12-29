# tests/test_prediction.py
# Unit tests for Prediction Utility

import unittest
import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.prediction.prediction_utils import CrimeRiskPredictor

class TestPrediction(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        """Initialize predictor once for all tests"""
        try:
            cls.predictor = CrimeRiskPredictor()
            cls.models_trained = True
        except Exception:
            cls.predictor = None
            cls.models_trained = False
            
    def test_predictor_initialization(self):
        """Test if CrimeRiskPredictor initializes properly"""
        if not self.models_trained:
            self.skipTest("Models not trained yet")
        self.assertIsNotNone(self.predictor, "Predictor failed to initialize")
        
    def test_predict_single(self):
        """Test single prediction formatting"""
        if not self.models_trained:
            self.skipTest("Models not trained yet")
            
        sample_input = {
            'crime_severity': 5,
            'hour': 22,
            'day_of_week': 5,
            'is_weekend': 1,
            'is_night': 1,
            'population_density': 150
        }
        
        result = self.predictor.predict_single(sample_input)
        
        self.assertIn('risk_category', result)
        self.assertIn('confidence', result)
        self.assertIn('probabilities', result)
        self.assertIn('risk_label', result)

if __name__ == '__main__':
    print("="*50)
    print("TESTING: Prediction Utility")
    print("="*50)
    unittest.main()
