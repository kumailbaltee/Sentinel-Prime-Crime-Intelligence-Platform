# src/preprocessing/data_cleaner.py
# Code #1: Data Loading and Cleaning for Crime Forecast Engine

import pandas as pd
import numpy as np
import os

print("="*60)
print("CODE #1: DATA CLEANING FOR CRIME FORECAST ENGINE")
print("="*60)

# ============================================
# STEP 1: Load the data
# ============================================
print("\n[1] Loading data...")

# Define file paths
input_path = "data/raw/module2_crime_forecast_data.csv"
output_path = "data/processed/cleaned_data.csv"

# Check if file exists
if not os.path.exists(input_path):
    print(f"❌ Error: File not found at {input_path}")
    print("Please copy your CSV file to data/raw/crime_data.csv")
    exit()

# Load CSV
df = pd.read_csv(input_path)
print(f" Loaded {len(df):,} records with {len(df.columns)} columns")

# ============================================
# STEP 2: Check basic info
# ============================================
print("\n[2] Basic dataset info:")
print("-"*40)
print(f"   Rows: {len(df):,}")
print(f"   Columns: {len(df.columns)}")
print(f"   Memory usage: {df.memory_usage(deep=True).sum() / 1024**2:.2f} MB")

# ============================================
# STEP 3: Check missing values
# ============================================
print("\n[3] Missing values check:")
print("-"*40)
missing = df.isnull().sum()
missing_pct = (missing / len(df)) * 100

missing_df = pd.DataFrame({
    'Missing_Count': missing,
    'Missing_Percent': missing_pct
})
missing_df = missing_df[missing_df['Missing_Count'] > 0]

if len(missing_df) == 0:
    print("    No missing values found!")
else:
    print(missing_df)
    
    # Drop columns with >50% missing values
    cols_to_drop = missing_df[missing_df['Missing_Percent'] > 50].index.tolist()
    if cols_to_drop:
        df = df.drop(columns=cols_to_drop)
        print(f"\n   Dropped {len(cols_to_drop)} columns with >50% missing values")

# ============================================
# STEP 4: Check data types
# ============================================
print("\n[4] Data types:")
print("-"*40)
print(df.dtypes.value_counts())

# ============================================
# STEP 5: Fix data types if needed
# ============================================
print("\n[5] Fixing data types...")

# Convert date columns to datetime if they exist
date_columns = ['date', 'datetime', 'timestamp', 'Date', 'DateTime']
for col in date_columns:
    if col in df.columns:
        df[col] = pd.to_datetime(df[col], errors='coerce')
        print(f"   Converted '{col}' to datetime")

# Ensure numeric columns are proper numbers
numeric_columns = ['latitude', 'longitude', 'risk_score', 'prediction_confidence', 
                   'population_density', 'previous_crime_count_30d', 'hour', 
                   'day', 'month', 'year']
for col in numeric_columns:
    if col in df.columns:
        df[col] = pd.to_numeric(df[col], errors='coerce')

print("    Data types fixed")

# ============================================
# STEP 6: Check for duplicates
# ============================================
print("\n[6] Duplicates check:")
print("-"*40)
duplicates = df.duplicated().sum()
print(f"   Duplicate rows: {duplicates:,}")
if duplicates > 0:
    df = df.drop_duplicates()
    print(f"   Removed {duplicates:,} duplicates")

# ============================================
# STEP 7: Check for outliers in risk_score
# ============================================
print("\n[7] Outliers in risk_score:")
print("-"*40)
if 'risk_score' in df.columns:
    q1 = df['risk_score'].quantile(0.25)
    q3 = df['risk_score'].quantile(0.75)
    iqr = q3 - q1
    lower_bound = q1 - 1.5 * iqr
    upper_bound = q3 + 1.5 * iqr
    
    outliers = df[(df['risk_score'] < lower_bound) | (df['risk_score'] > upper_bound)]
    print(f"   Risk score range: {df['risk_score'].min()} - {df['risk_score'].max()}")
    print(f"   Outliers: {len(outliers):,} ({(len(outliers)/len(df))*100:.2f}%)")
    
    # Cap outliers at 0 and 100 (risk score should be between 0-100)
    df['risk_score'] = df['risk_score'].clip(0, 100)
    print("    Capped risk_score between 0-100")

# ============================================
# STEP 8: Summary statistics of key columns
# ============================================
print("\n[8] Summary statistics for numeric columns:")
print("-"*40)
numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
if numeric_cols:
    print(df[numeric_cols].describe().round(2))

# ============================================
# STEP 9: Save cleaned data
# ============================================
print("\n[9] Saving cleaned data...")
df.to_csv(output_path, index=False)
print(f"    Saved to: {output_path}")
print(f"   Final shape: {df.shape[0]:,} rows, {df.shape[1]} columns")

# ============================================
# STEP 10: Show first 5 rows
# ============================================
print("\n[10] First 5 rows (preview):")
print("-"*40)
print(df.head().to_string())

print("\n" + "="*60)
print(" CODE #1 COMPLETE!")
print("="*60)
print("\n Next code will be: feature_engineering.py")
print("   (Creating time-based and location-based features for ML)")