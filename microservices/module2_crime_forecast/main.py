# main.py
# Complete pipeline runner for Module 2

import subprocess
import sys
import os

print("="*60)
print("SENTINEL PRIME - MODULE 2")
print("Crime Forecast Engine - Complete Pipeline")
print("="*60)

print("\nSelect an option:")
print("1. Run Complete Pipeline (Data -> Train -> Predict -> Map)")
print("2. Train Random Forest Model Only")
print("3. Train Logistic Regression Only")
print("4. Generate Heatmap Only")
print("5. Start Flask API Server")
print("6. Test Prediction")
print("7. Exit")

choice = input("\nEnter your choice (1-7): ")

if choice == '1':
    print("\n[1/5] Running data cleaner...")
    subprocess.run([sys.executable, "src/preprocessing/data_cleaner.py"])
    
    print("\n[2/5] Running feature engineering...")
    subprocess.run([sys.executable, "src/preprocessing/feature_engineering.py"])
    
    print("\n[3/5] Training Random Forest...")
    subprocess.run([sys.executable, "src/models/train_random_forest.py"])
    
    print("\n[4/5] Training Logistic Regression...")
    subprocess.run([sys.executable, "src/models/train_logistic_regression.py"])
    
    print("\n[5/5] Generating heatmap...")
    subprocess.run([sys.executable, "src/visualization/heatmap_generator.py"])
    
    print("\n Complete pipeline finished!")

elif choice == '2':
    subprocess.run([sys.executable, "src/models/train_random_forest.py"])

elif choice == '3':
    subprocess.run([sys.executable, "src/models/train_logistic_regression.py"])

elif choice == '4':
    subprocess.run([sys.executable, "src/visualization/heatmap_generator.py"])

elif choice == '5':
    subprocess.run([sys.executable, "src/api/flask_app.py"])

elif choice == '6':
    subprocess.run([sys.executable, "src/prediction/predict_risk.py"])

else:
    print("Exiting...")