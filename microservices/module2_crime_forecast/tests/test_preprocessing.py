# tests/test_preprocessing.py
# Unit tests for data preprocessing - FIXED

import unittest
import pandas as pd
import os
import sys

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

class TestDataPreprocessing(unittest.TestCase):
    
    def setUp(self):
        """Load data before each test"""
        # Try different possible paths
        possible_paths = [
            "data/raw/crime_data.csv",
            "../data/raw/crime_data.csv",
            os.path.join(os.path.dirname(__file__), "../data/raw/crime_data.csv")
        ]
        
        self.df = None
        for path in possible_paths:
            if os.path.exists(path):
                self.df = pd.read_csv(path)
                break
        
        if self.df is not None:
            print(f"✅ Data loaded from: {path}")
    
    def test_file_exists(self):
        """Test if crime data file exists"""
        exists = os.path.exists("data/raw/crime_data.csv") or \
                 os.path.exists("../data/raw/crime_data.csv")
        self.assertTrue(exists, "❌ Crime data file missing! Run data generator first.")
    
    def test_data_loaded(self):
        """Test if data loads properly"""
        if self.df is None:
            self.skipTest("Data file not found - run python src/preprocessing/data_cleaner.py first")
        self.assertIsNotNone(self.df, "Data not loaded")
        self.assertGreater(len(self.df), 0, "Data is empty")
        print(f"✅ Data loaded: {len(self.df)} records")
    
    def test_required_columns(self):
        """Test if all required columns exist"""
        if self.df is None:
            self.skipTest("Data file not found")
        required = ['latitude', 'longitude', 'crime_type', 'risk_score']
        for col in required:
            self.assertIn(col, self.df.columns, f"Column {col} missing!")
        print("✅ All required columns present")
    
    def test_no_missing_values(self):
        """Test for missing values in critical columns"""
        if self.df is None:
            self.skipTest("Data file not found")
        critical_cols = ['latitude', 'longitude', 'risk_score']
        missing = self.df[critical_cols].isnull().sum().sum()
        self.assertEqual(missing, 0, f"Missing values found: {missing}")
        print("✅ No missing values in critical columns")
    
    def test_risk_score_range(self):
        """Test if risk score is between 0 and 100"""
        if self.df is None:
            self.skipTest("Data file not found")
        risk_min = self.df['risk_score'].min()
        risk_max = self.df['risk_score'].max()
        self.assertGreaterEqual(risk_min, 0, "Risk score below 0")
        self.assertLessEqual(risk_max, 100, "Risk score above 100")
        print(f"✅ Risk score range: {risk_min} - {risk_max}")

if __name__ == '__main__':
    print("="*50)
    print("TESTING: Data Preprocessing")
    print("="*50)
    # First check if data exists
    if not os.path.exists("data/raw/crime_data.csv"):
        print("\n⚠️ Warning: data/raw/crime_data.csv not found!")
        print("Please run: python src/preprocessing/data_cleaner.py first")
        print("")
    unittest.main()