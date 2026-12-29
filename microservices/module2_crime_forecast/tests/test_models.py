# tests/test_models.py
# Unit tests for ML Models

import unittest
import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

class TestModels(unittest.TestCase):
    
    def test_random_forest_model_exists(self):
        """Test if Random Forest model file exists"""
        self.assertTrue(os.path.exists("models_saved/random_forest_model.pkl"), "Random Forest model missing!")

    def test_logistic_regression_model_exists(self):
        """Test if Logistic Regression model file exists"""
        self.assertTrue(os.path.exists("models_saved/logistic_regression_model.pkl"), "Logistic Regression model missing!")

    def test_scaler_exists(self):
        """Test if StandardScaler file exists"""
        self.assertTrue(os.path.exists("models_saved/scaler.pkl"), "Scaler file missing!")

    def test_feature_columns_exists(self):
        """Test if Feature columns list file exists"""
        self.assertTrue(os.path.exists("models_saved/feature_columns.pkl"), "Feature columns file missing!")

if __name__ == '__main__':
    print("="*50)
    print("TESTING: Machine Learning Models")
    print("="*50)
    unittest.main()
