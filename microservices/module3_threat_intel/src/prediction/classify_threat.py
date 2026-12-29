import joblib
import pandas as pd
import re
import nltk
import os
from nltk.corpus import stopwords
from nltk.stem import PorterStemmer

# Add parent directory to path to allow importing from nlp
import sys
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from nlp.classifier_bert import TransformerClassifier

nltk.download('stopwords', quiet=True)

print("=" * 60)
print("CODE #5: ENHANCED THREAT CLASSIFIER - Module 3")
print("=" * 60)

# ============================================================
# Initialize Models
# ============================================================
print("\n[1] Initializing classification engines...")

# ML Model (Fast)
ML_MODEL_PATH = "models_saved/threat_classifier.pkl"
TFIDF_PATH = "models_saved/tfidf_vectorizer.pkl"
LE_PATH = "models_saved/label_encoder.pkl"

ml_model = None
tfidf = None
le = None

if os.path.exists(ML_MODEL_PATH):
    ml_model = joblib.load(ML_MODEL_PATH)
    tfidf = joblib.load(TFIDF_PATH)
    le = joblib.load(LE_PATH)
    print(f"  - Scikit-Learn model loaded successfully")

# Transformer Model (Accurate but Slow)
transformer_model = None
try:
    transformer_model = TransformerClassifier()
    print(f"  - Transformer engine initialized successfully")
except Exception as e:
    print(f"  - Warning: Could not initialize Transformer: {e}")

# ============================================================
# Text cleaning
# ============================================================
stemmer = PorterStemmer()
stop_words = set(stopwords.words('english'))
KEEP_WORDS = {
    "not", "no", "against", "attack", "threat", "bomb", "weapon",
    "kill", "armed", "danger", "urgent", "critical", "explosive"
}
stop_words = stop_words - KEEP_WORDS

def clean_text(text):
    text = str(text).lower()
    text = re.sub(r'[^a-zA-Z\s]', '', text)
    text = re.sub(r'\s+', ' ', text).strip()
    tokens = text.split()
    tokens = [stemmer.stem(t) for t in tokens if t not in stop_words]
    return ' '.join(tokens)

# ============================================================
# Classify single report
# ============================================================
def classify_report(text, use_transformer=False):
    # Default fallback to ML
    if not use_transformer and ml_model:
        cleaned = clean_text(text)
        vectorized = tfidf.transform([cleaned])
        prediction = ml_model.predict(vectorized)[0]
        probabilities = ml_model.predict_proba(vectorized)[0]

        threat_level = le.inverse_transform([prediction])[0]
        confidence = round(float(max(probabilities)) * 100, 2)

        class_probs = {}
        for i, cls in enumerate(le.classes_):
            class_probs[cls] = round(float(probabilities[i]) * 100, 2)

        return {
            "threat_level": threat_level,
            "confidence": confidence,
            "probabilities": class_probs,
            "engine": "Scikit-Learn (Fast)"
        }
    
    # Transformer Path
    if transformer_model:
        label, score = transformer_model.classify(text)
        return {
            "threat_level": label,
            "confidence": round(score * 100, 2),
            "probabilities": {label: round(score * 100, 2)},
            "engine": "Transformer (BERT)"
        }
    
    return {"threat_level": "Unknown", "confidence": 0, "engine": "None"}

# ============================================================
# Classify full dataset
# ============================================================
def classify_dataset(input_path, output_path):
    df = pd.read_csv(input_path)
    print(f"\n[2] Classifying {len(df)} reports using ML engine...")

    predictions = []
    confidences = []

    for i, row in df.iterrows():
        result = classify_report(row['report_text'], use_transformer=False)
        predictions.append(result['threat_level'])
        confidences.append(result['confidence'])

    df['predicted_level'] = predictions
    df['confidence'] = confidences
    
    if 'threat_level' in df.columns:
        df['correct'] = df['threat_level'] == df['predicted_level']
        accuracy = df['correct'].mean() * 100
        print(f"Overall Accuracy: {accuracy:.2f}%")

    df.to_csv(output_path, index=False)
    print(f"\nSaved: {output_path}")
    return df

# ============================================================
# Test on sample reports
# ============================================================
def run_tests():
    test_reports = [
        "Explosive device found near Islamabad power grid. Bomb disposal squad called.",
        "Minor disturbance at the park, crowd dispersed."
    ]

    print("\n[3] Testing hybrid classification:")
    for text in test_reports:
        print(f"\nText: {text}")
        res_ml = classify_report(text, use_transformer=False)
        print(f"  ML Output: {res_ml['threat_level']} ({res_ml['confidence']}%)")
        
        # Transformer is slow, only test if needed
        # res_tr = classify_report(text, use_transformer=True)
        # print(f"  BERT Output: {res_tr['threat_level']} ({res_tr['confidence']}%)")

if __name__ == "__main__":
    run_tests()
    print("\n" + "=" * 60)
    input_file = "data/processed/reports_with_keywords.csv"
    output_file = "data/outputs/predictions.csv"
    if os.path.exists(input_file):
        classify_dataset(input_file, output_file)
    print("\nClassification complete!")