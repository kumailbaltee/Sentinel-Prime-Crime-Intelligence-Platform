# src/models/train_random_fosrest.py
# Code #3: Train Random Forest Model for Crime Risk Prediction

import pandas as pd
import numpy as np
import os
import joblib
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix, classification_report
from sklearn.preprocessing import StandardScaler

print("="*60)
print("CODE #3: RANDOM FOREST MODEL TRAINING")
print("Crime Risk Prediction - Module 2")
print("="*60)

# ============================================
# STEP 1: Load feature-engineered data
# ============================================
print("\n[1] Loading feature-engineered data...")

input_path = "data/processed/feature_engineered_data.csv"

if not os.path.exists(input_path):
    print(f"❌ Error: {input_path} not found!")
    print("Please run feature_engineering.py first.")
    exit()

df = pd.read_csv(input_path)
print(f" Loaded {len(df):,} records with {len(df.columns)} columns")

# ============================================
# STEP 2: Define features and target
# ============================================
print("\n[2] Defining features (X) and target (y)...")

# Target variable
if 'risk_label' not in df.columns:
    print("❌ Error: 'risk_label' not found in data!")
    print("Please run feature_engineering.py first.")
    exit()

y = df['risk_label']
print(f" Target (y): risk_label")
print(f"   Unique values: {sorted(y.unique())} (0=Low, 1=Medium, 2=High, 3=Critical)")

# Get actual unique classes in data
actual_classes = sorted(y.unique())
actual_class_names = []
for c in actual_classes:
    if c == 0:
        actual_class_names.append('Low')
    elif c == 1:
        actual_class_names.append('Medium')
    elif c == 2:
        actual_class_names.append('High')
    elif c == 3:
        actual_class_names.append('Critical')

print(f"   Actual classes in data: {actual_class_names}")
print(f"   Distribution:\n{y.value_counts().sort_index().to_string()}")

# Feature columns to exclude (non-numeric, target, identifiers)
exclude_cols = [
    'risk_label', 'risk_score', 'risk_category', 
    'city', 'area_type', 'crime_type', 'hour_bin', 'season', 'day_part',
    'location_zone', 'lat_zone', 'lon_zone', 'crime_npb_code',
    'prediction_confidence', 'confidence_lower', 'confidence_upper',
    'latitude', 'longitude'
]

# Select numeric features only
feature_cols = [col for col in df.columns if col not in exclude_cols and df[col].dtype in ['int64', 'float64', 'int32', 'float32']]
feature_cols = [col for col in feature_cols if not df[col].dtype == 'object']

X = df[feature_cols]

print(f" Features (X): {len(feature_cols)} columns")
print(f"   Features list: {feature_cols[:15]}..." if len(feature_cols) > 15 else f"   Features: {feature_cols}")

# ============================================
# STEP 3: Check for missing values
# ============================================
print("\n[3] Checking for missing values...")
if X.isnull().sum().sum() > 0:
    print("    Missing values found! Filling with 0...")
    X = X.fillna(0)
else:
    print("    No missing values")

# ============================================
# STEP 4: Split data (80% train, 20% test)
# ============================================
print("\n[4] Splitting data into train and test sets...")
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

print(f"   Train set: {len(X_train):,} records")
print(f"   Test set: {len(X_test):,} records")

# ============================================
# STEP 5: Feature scaling
# ============================================
print("\n[5] Scaling features...")
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)

print("    Features scaled using StandardScaler")

# ============================================
# STEP 6: Train Random Forest Model
# ============================================
print("\n[6] Training Random Forest Classifier...")
print("   (This may take 1-2 minutes for 50,000 records)")

rf_model = RandomForestClassifier(
    n_estimators=100,
    max_depth=15,
    min_samples_split=20,
    min_samples_leaf=10,
    random_state=42,
    n_jobs=-1,
    verbose=0
)

rf_model.fit(X_train_scaled, y_train)
print("    Model training complete!")

# ============================================
# STEP 7: Make predictions
# ============================================
print("\n[7] Making predictions on test set...")
y_pred = rf_model.predict(X_test_scaled)
y_pred_proba = rf_model.predict_proba(X_test_scaled)

# ============================================
# STEP 8: Evaluate model performance
# ============================================
print("\n[8] Model Performance Metrics:")
print("-"*40)

accuracy = accuracy_score(y_test, y_pred)
precision = precision_score(y_test, y_pred, average='weighted')
recall = recall_score(y_test, y_pred, average='weighted')
f1 = f1_score(y_test, y_pred, average='weighted')

print(f"    Accuracy:  {accuracy * 100:.2f}%")
print(f"    Precision: {precision * 100:.2f}%")
print(f"    Recall:    {recall * 100:.2f}%")
print(f"    F1-Score:  {f1 * 100:.2f}%")

# Confusion Matrix
print("\n Confusion Matrix:")
print("   (Rows: Actual, Columns: Predicted)")
cm = confusion_matrix(y_test, y_pred)
print(cm)

# Classification Report (FIXED - using actual classes)
print("\n Classification Report:")
print(classification_report(y_test, y_pred, target_names=actual_class_names))

# ============================================
# STEP 9: Feature Importance
# ============================================
print("\n[9] Feature Importance (Top 10):")
print("-"*40)

feature_importance = pd.DataFrame({
    'feature': feature_cols,
    'importance': rf_model.feature_importances_
}).sort_values('importance', ascending=False)

print(feature_importance.head(10).to_string(index=False))

# ============================================
# STEP 10: Save model and scaler
# ============================================
print("\n[10] Saving model and scaler...")

os.makedirs("models_saved", exist_ok=True)

model_path = "models_saved/random_forest_model.pkl"
joblib.dump(rf_model, model_path)
print(f"    Model saved to: {model_path}")

scaler_path = "models_saved/scaler.pkl"
joblib.dump(scaler, scaler_path)
print(f"    Scaler saved to: {scaler_path}")

feature_cols_path = "models_saved/feature_columns.pkl"
joblib.dump(feature_cols, feature_cols_path)
print(f"    Feature columns saved to: {feature_cols_path}")

# Save class mapping
class_mapping = {0: 'Low', 1: 'Medium', 2: 'High', 3: 'Critical'}
joblib.dump(class_mapping, "models_saved/class_mapping.pkl")
print("    Class mapping saved")

# ============================================
# STEP 11: Save evaluation summary
# ============================================
print("\n[11] Saving evaluation summary...")

evaluation_summary = {
    'model': 'Random Forest Classifier',
    'accuracy': accuracy,
    'precision': precision,
    'recall': recall,
    'f1_score': f1,
    'train_size': len(X_train),
    'test_size': len(X_test),
    'n_features': len(feature_cols),
    'classes_in_data': actual_class_names
}

summary_df = pd.DataFrame([evaluation_summary])
summary_df.to_csv("models_saved/evaluation_summary.csv", index=False)
print("    Evaluation summary saved")

# ============================================
# FINAL SUMMARY
# ============================================
print("\n" + "="*60)
print(" CODE #3 COMPLETE!")
print("="*60)
print("\n Model Performance Summary:")
print(f"    Accuracy:  {accuracy * 100:.2f}%")
print(f"    Precision: {precision * 100:.2f}%")
print(f"    Recall:    {recall * 100:.2f}%")
print(f"    F1-Score:  {f1 * 100:.2f}%")
print("\n Saved Files:")
print(f"   - models_saved/random_forest_model.pkl")
print(f"   - models_saved/scaler.pkl")
print(f"   - models_saved/feature_columns.pkl")
print(f"   - models_saved/class_mapping.pkl")
print(f"   - models_saved/evaluation_summary.csv")
print("\n Next code will be: predict_risk.py (Make crime predictions)")