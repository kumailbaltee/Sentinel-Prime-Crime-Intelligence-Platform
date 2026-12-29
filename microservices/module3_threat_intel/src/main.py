import os
from nlp.full_pipeline import IntelligencePipeline
from nlp.classifier_bert import TransformerClassifier
from visualization.entity_mapping import create_entity_map
from visualization.report_generator import generate_intelligence_report

def run_pipeline():
    print("🚀 Starting Sentinel Prime Intelligence Pipeline...")
    
    # 1. Preprocessing & TF-IDF
    pipeline = IntelligencePipeline()
    pipeline.process_reports(
        "data/processed/cleaned_reports.csv",
        "data/processed/reports_with_tfidf.csv"
    )
    
    # 2. Transformer Classification
    classifier = TransformerClassifier()
    classifier.process_dataset(
        "data/processed/reports_with_tfidf.csv",
        "data/outputs/transformer_predictions.csv"
    )
    
    # 3. Visualization & Reports
    create_entity_map(
        "data/processed/reports_with_entities.csv",
        "data/outputs/entity_network.html"
    )
    
    generate_intelligence_report(
        "data/outputs/behavioral_patterns.json",
        "data/outputs/intelligence_report.html"
    )
    
    print("✅ Module 3 Pipeline execution finished successfully!")

if __name__ == "__main__":
    run_pipeline()
