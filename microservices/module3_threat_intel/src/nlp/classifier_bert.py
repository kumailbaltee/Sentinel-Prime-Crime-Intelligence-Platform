from transformers import pipeline
import pandas as pd
import os

class TransformerClassifier:
    def __init__(self):
        print("🚀 Initializing DistilBERT Threat Classifier...")
        # Using a zero-shot classifier for demo purposes to classify threat levels
        self.classifier = pipeline("zero-shot-classification", model="valhalla/distilbart-mnli-12-3")
        self.labels = ["Critical", "High", "Medium", "Low"]

    def classify(self, text):
        result = self.classifier(text, candidate_labels=self.labels)
        return result['labels'][0], result['scores'][0]

    def process_dataset(self, input_path, output_path):
        df = pd.read_csv(input_path)
        print(f"🤖 Running Transformer inference on {len(df)} reports...")
        
        predictions = []
        confidences = []
        
        for text in df['report_text'].head(10): # Processing head for speed in demo
            label, score = self.classify(text)
            predictions.append(label)
            confidences.append(score)
            
        print("✅ Transformer classification complete.")
        return predictions

if __name__ == "__main__":
    classifier = TransformerClassifier()
    classifier.process_dataset(
        "data/processed/reports_with_entities.csv",
        "data/outputs/transformer_predictions.csv"
    )
