import os
import sys

print("=" * 60)
print("   SENTINEL PRIME - MODULE 3")
print("   Threat Intelligence Analyzer")
print("=" * 60)

def run_pipeline():

    # STEP 1: Generate Dataset
    print("\n[STEP 1] Generating synthetic dataset...")
    os.system("python data/raw/generate_dataset.py")

    # STEP 2: Clean Text
    print("\n[STEP 2] Cleaning and preprocessing text...")
    os.system("python src/preprocessing/text_cleaner.py")

    # STEP 3: Train Model
    print("\n[STEP 3] Training threat classifier...")
    os.system("python src/models/train_classifier.py")

    # STEP 4: Extract Entities
    print("\n[STEP 4] Extracting entities from reports...")
    os.system("python src/nlp/entity_extractor.py")

    # STEP 5: Detect Keywords
    print("\n[STEP 5] Detecting suspicious keywords...")
    os.system("python src/nlp/keyword_detector.py")

    # STEP 6: Classify Threats
    print("\n[STEP 6] Classifying all threat reports...")
    os.system("python src/prediction/classify_threat.py")

    # STEP 7: Detect Behavioral Patterns
    print("\n[STEP 7] Detecting behavioral patterns and mapping networks...")
    os.system("python src/analysis/behavioral_analysis.py")

    # STEP 8: Generate Visualizations
    print("\n[STEP 8] Generating visualizations and charts...")
    os.system("python src/visualization/threat_visualizer.py")

    print("\n" + "=" * 60)
    print("PIPELINE COMPLETE!")
    print("=" * 60)
    print("\nOutput files:")
    print("  data/outputs/predictions.csv")
    print("  data/outputs/threat_distribution.png")
    print("  data/outputs/threats_by_city.png")
    print("  data/outputs/keyword_scores.png")
    print("  data/outputs/monthly_trends.png")
    print("  data/outputs/source_distribution.png")
    print("  data/outputs/confusion_matrix.png")
    print("\nTo start API server:")
    print("  python src/api/flask_app.py")
    print("  Running on http://localhost:5002")

if __name__ == "__main__":
    run_pipeline()