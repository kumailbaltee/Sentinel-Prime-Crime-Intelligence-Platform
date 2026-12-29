import pandas as pd
import nltk
from nltk.corpus import stopwords
from nltk.tokenize import word_tokenize
from sklearn.feature_extraction.text import TfidfVectorizer
import joblib
import os

# Download necessary NLTK data
nltk.download('punkt', quiet=True)
nltk.download('punkt_tab', quiet=True)
nltk.download('stopwords', quiet=True)

class IntelligencePipeline:
    def __init__(self, max_features=5000):
        self.vectorizer = TfidfVectorizer(max_features=max_features, stop_words='english')
        self.stop_words = set(stopwords.words('english'))

    def clean_text(self, text):
        tokens = word_tokenize(text.lower())
        tokens = [t for t in tokens if t.isalnum() and t not in self.stop_words]
        return " ".join(tokens)

    def process_reports(self, input_path, output_path):
        print(f"🧵 Processing intelligence reports from {input_path}...")
        df = pd.read_csv(input_path)
        
        df['cleaned_text'] = df['report_text'].apply(self.clean_text)
        
        # TF-IDF Extraction
        tfidf_matrix = self.vectorizer.fit_transform(df['cleaned_text'])
        print(f"✅ TF-IDF extraction complete. Features: {tfidf_matrix.shape[1]}")
        
        # Save artifacts
        os.makedirs("models_saved", exist_ok=True)
        joblib.dump(self.vectorizer, "models_saved/tfidf_vectorizer.pkl")
        
        df.to_csv(output_path, index=False)
        return df

if __name__ == "__main__":
    pipeline = IntelligencePipeline()
    pipeline.process_reports(
        "data/processed/cleaned_reports.csv",
        "data/processed/reports_with_tfidf.csv"
    )
