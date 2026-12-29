import pandas as pd
import numpy as np
import joblib
import os
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import classification_report, accuracy_score, confusion_matrix
import matplotlib.pyplot as plt
import seaborn as sns

print("=" * 60)
print("CODE #2: THREAT CLASSIFIER TRAINING - Module 3")
print("=" * 60)

# ============================================================
# STEP 1: Load cleaned data
# ============================================================
print("\n[1] Loading cleaned data...")
df = pd.read_csv("data/processed/cleaned_reports.csv")
print(f"Total reports: {len(df)}")
print(f"Threat level distribution:\n{df['threat_level'].value_counts()}")

# ============================================================
# STEP 2: Encode labels
# ============================================================
print("\n[2] Encoding labels...")
le = LabelEncoder()
df['label'] = le.fit_transform(df['threat_level'])
print(f"Classes: {list(le.classes_)}")
print(f"Encoded as: {list(range(len(le.classes_)))}")

# ============================================================
# STEP 3: TF-IDF Vectorization
# ============================================================
print("\n[3] TF-IDF Vectorization...")
tfidf = TfidfVectorizer(
    max_features=5000,
    ngram_range=(1, 2),
    min_df=2
)
X = tfidf.fit_transform(df['cleaned_text'])
y = df['label']
print(f"Feature matrix shape: {X.shape}")

# ============================================================
# STEP 4: Train/Test Split
# ============================================================
print("\n[4] Splitting data...")
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)
print(f"Training samples: {X_train.shape[0]}")
print(f"Testing samples: {X_test.shape[0]}")

# ============================================================
# STEP 5: Train Logistic Regression
# ============================================================
print("\n[5] Training Logistic Regression...")
lr_model = LogisticRegression(max_iter=1000, random_state=42)
lr_model.fit(X_train, y_train)
lr_pred = lr_model.predict(X_test)
lr_acc = accuracy_score(y_test, lr_pred)
print(f"Logistic Regression Accuracy: {lr_acc:.4f}")

# ============================================================
# STEP 6: Train Random Forest
# ============================================================
print("\n[6] Training Random Forest...")
rf_model = RandomForestClassifier(n_estimators=100, random_state=42)
rf_model.fit(X_train, y_train)
rf_pred = rf_model.predict(X_test)
rf_acc = accuracy_score(y_test, rf_pred)
print(f"Random Forest Accuracy: {rf_acc:.4f}")

# ============================================================
# STEP 7: Select best model
# ============================================================
print("\n[7] Selecting best model...")
if rf_acc >= lr_acc:
    best_model = rf_model
    best_pred = rf_pred
    best_name = "Random Forest"
else:
    best_model = lr_model
    best_pred = lr_pred
    best_name = "Logistic Regression"
print(f"Best model: {best_name} with accuracy {max(rf_acc, lr_acc):.4f}")

# ============================================================
# STEP 8: Classification Report
# ============================================================
print("\n[8] Classification Report:")
print(classification_report(y_test, best_pred, target_names=le.classes_))

# ============================================================
# STEP 9: Save confusion matrix
# ============================================================
print("\n[9] Saving confusion matrix...")
os.makedirs("data/outputs", exist_ok=True)
cm = confusion_matrix(y_test, best_pred)
plt.figure(figsize=(8, 6))
sns.heatmap(
    cm,
    annot=True,
    fmt='d',
    cmap='Reds',
    xticklabels=le.classes_,
    yticklabels=le.classes_
)
plt.title('Threat Classification - Confusion Matrix')
plt.ylabel('Actual')
plt.xlabel('Predicted')
plt.tight_layout()
plt.savefig("data/outputs/confusion_matrix.png")
plt.close()
print("Saved: data/outputs/confusion_matrix.png")

# ============================================================
# STEP 10: Save model comparison
# ============================================================
comparison_df = pd.DataFrame({
    'Model': ['Logistic Regression', 'Random Forest'],
    'Accuracy': [lr_acc, rf_acc]
})
comparison_df.to_csv("models_saved/model_comparison.csv", index=False)
print("Saved: models_saved/model_comparison.csv")

# ============================================================
# STEP 11: Save models and artifacts
# ============================================================
print("\n[10] Saving models and artifacts...")
os.makedirs("models_saved", exist_ok=True)
joblib.dump(best_model, "models_saved/threat_classifier.pkl")
joblib.dump(tfidf, "models_saved/tfidf_vectorizer.pkl")
joblib.dump(le, "models_saved/label_encoder.pkl")
print("Saved: models_saved/threat_classifier.pkl")
print("Saved: models_saved/tfidf_vectorizer.pkl")
print("Saved: models_saved/label_encoder.pkl")

print("\n" + "=" * 60)
print("TRAINING COMPLETE!")
print("=" * 60)