# src/preprocessing/feature_engineering.py
# Code #2: Feature Engineering for Crime Forecast Engine

import pandas as pd
import numpy as np
import os

print("="*60)
print("CODE #2: FEATURE ENGINEERING FOR CRIME FORECAST ENGINE")
print("="*60)

# ============================================
# STEP 1: Load cleaned data
# ============================================
print("\n[1] Loading cleaned data...")

input_path = "data/processed/cleaned_data.csv"
output_path = "data/processed/feature_engineered_data.csv"

df = pd.read_csv(input_path)
print(f" Loaded {len(df):,} records with {len(df.columns)} columns")

# ============================================
# STEP 2: Create Time-Based Features
# ============================================
print("\n[2] Creating time-based features...")

# Hour bins (peak hours categorization)
if 'hour' in df.columns:
    def get_hour_bin(hour):
        if hour in [22, 23, 0, 1, 2, 3, 4]:
            return 'late_night'
        elif hour in [5, 6, 7, 8]:
            return 'early_morning'
        elif hour in [9, 10, 11, 12, 13, 14, 15, 16]:
            return 'daytime'
        elif hour in [17, 18, 19, 20, 21]:
            return 'evening'
        return 'other'
    
    df['hour_bin'] = df['hour'].apply(get_hour_bin)
    print("    Created 'hour_bin' feature")

# Season based on month
if 'month' in df.columns:
    def get_season(month):
        if month in [12, 1, 2]:
            return 'winter'
        elif month in [3, 4, 5]:
            return 'spring'
        elif month in [6, 7, 8]:
            return 'summer'
        else:
            return 'autumn'
    
    df['season'] = df['month'].apply(get_season)
    print("    Created 'season' feature")

# Day part (morning, afternoon, evening, night)
if 'hour' in df.columns:
    def get_day_part(hour):
        if 5 <= hour < 12:
            return 'morning'
        elif 12 <= hour < 17:
            return 'afternoon'
        elif 17 <= hour < 21:
            return 'evening'
        else:
            return 'night'
    
    df['day_part'] = df['hour'].apply(get_day_part)
    print("    Created 'day_part' feature")

# ============================================
# STEP 3: Create Location-Based Features
# ============================================
print("\n[3] Creating location-based features...")

# City encoding (one-hot encoding for ML)
if 'city' in df.columns:
    city_dummies = pd.get_dummies(df['city'], prefix='city')
    df = pd.concat([df, city_dummies], axis=1)
    print(f"    Created {len(city_dummies.columns)} city dummy features")

# Area type encoding
if 'area_type' in df.columns:
    area_dummies = pd.get_dummies(df['area_type'], prefix='area')
    df = pd.concat([df, area_dummies], axis=1)
    print(f"    Created {len(area_dummies.columns)} area type dummy features")

# Crime risk zone based on coordinates
if 'latitude' in df.columns and 'longitude' in df.columns:
    # Create grid zones (rough clustering)
    df['lat_zone'] = (df['latitude'] * 100).astype(int) % 10
    df['lon_zone'] = (df['longitude'] * 100).astype(int) % 10
    df['location_zone'] = df['lat_zone'].astype(str) + "_" + df['lon_zone'].astype(str)
    print("    Created location zone features")

# ============================================
# STEP 4: Create Crime-Type Features
# ============================================
print("\n[4] Creating crime-type features...")

# One-hot encode crime type
if 'crime_type' in df.columns:
    crime_dummies = pd.get_dummies(df['crime_type'], prefix='crime')
    df = pd.concat([df, crime_dummies], axis=1)
    print(f"    Created {len(crime_dummies.columns)} crime type dummy features")

# Crime severity (already exists, but ensure numeric)
if 'crime_severity' in df.columns:
    df['crime_severity'] = pd.to_numeric(df['crime_severity'], errors='coerce')
    print("    Ensured crime_severity is numeric")

# ============================================
# STEP 5: Create Combined Risk Features
# ============================================
print("\n[5] Creating combined risk features...")

# Weekend night risk (higher risk combination)
if 'is_weekend' in df.columns and 'is_night' in df.columns:
    df['weekend_night'] = ((df['is_weekend'] == 1) & (df['is_night'] == 1)).astype(int)
    print("    Created 'weekend_night' feature")

# Holiday night risk
if 'is_holiday' in df.columns and 'is_night' in df.columns:
    df['holiday_night'] = ((df['is_holiday'] == 1) & (df['is_night'] == 1)).astype(int)
    print("    Created 'holiday_night' feature")

# Summer weekend risk
if 'is_summer' in df.columns and 'is_weekend' in df.columns:
    df['summer_weekend'] = ((df['is_summer'] == 1) & (df['is_weekend'] == 1)).astype(int)
    print("    Created 'summer_weekend' feature")

# ============================================
# STEP 6: Prepare Target Variable for ML
# ============================================
print("\n[6] Preparing target variable...")

# Use risk_category as target for classification
if 'risk_category' in df.columns:
    # Encode risk_category to numbers
    risk_mapping = {
        'Low': 0,
        'Medium': 1,
        'High': 2,
        'Critical': 3
    }
    df['risk_label'] = df['risk_category'].map(risk_mapping)
    print("    Created 'risk_label' (0=Low, 1=Medium, 2=High, 3=Critical)")

# Also keep risk_score for regression (if needed)
if 'risk_score' in df.columns:
    print(f"    Keep 'risk_score' for regression: range {df['risk_score'].min()} - {df['risk_score'].max()}")

# ============================================
# STEP 7: Select Features for ML Model
# ============================================
print("\n[7] Selecting final features for ML...")

# Define which columns to use as features
feature_columns = []

# Numeric features to include
numeric_features = [
    'hour', 'day', 'month', 'year', 'day_of_week',
    'population_density', 'previous_crime_count_30d',
    'crime_severity', 'prediction_confidence'
]

# Binary features
binary_features = ['is_weekend', 'is_night', 'is_summer', 'is_winter', 
                   'is_ramadan_season', 'is_holiday']

# Engineered features
engineered_features = ['weekend_night', 'holiday_night', 'summer_weekend']

# All dummy columns (city, area, crime)
dummy_columns = [col for col in df.columns if col.startswith(('city_', 'area_', 'crime_'))]

# Collect all features
all_features = []
for feat_list in [numeric_features, binary_features, engineered_features, dummy_columns]:
    for feat in feat_list:
        if feat in df.columns:
            all_features.append(feat)

print(f"    Selected {len(all_features)} features for ML model")
print(f"   Features: {all_features[:10]}..." if len(all_features) > 10 else f"   Features: {all_features}")

# ============================================
# STEP 8: Handle Missing Values (if any remain)
# ============================================
print("\n[8] Final missing value check...")
for col in all_features:
    if df[col].isnull().sum() > 0:
        df[col] = df[col].fillna(df[col].median() if df[col].dtype in ['int64', 'float64'] else df[col].mode()[0])
        print(f"   Filled missing values in '{col}'")

print("    All missing values handled")

# ============================================
# STEP 9: Save feature-engineered data
# ============================================
print("\n[9] Saving feature-engineered data...")
df.to_csv(output_path, index=False)
print(f"    Saved to: {output_path}")
print(f"   Final shape: {df.shape[0]:,} rows, {df.shape[1]} columns")

# ============================================
# STEP 10: Summary of new features
# ============================================
print("\n[10] Summary of all columns:")
print("-"*40)
print(f"   Total columns: {len(df.columns)}")
print(f"   Feature columns: {len(all_features)}")
print(f"   Target column: risk_label / risk_score")

# Show sample of new features
print("\n Sample of new features (first 3 rows):")
new_features_display = ['hour_bin', 'season', 'day_part', 'weekend_night', 'holiday_night', 'risk_label']
existing_display = [f for f in new_features_display if f in df.columns]
if existing_display:
    print(df[existing_display].head(3).to_string())

print("\n" + "="*60)
print(" CODE #2 COMPLETE!")
print("="*60)
print("\n Next code will be: Data Exploration (notebook)")
print("   Or directly: train_random_forest.py (if you want to skip EDA)")