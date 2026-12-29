import pandas as pd
import re
import nltk
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer

# NLTK downloads
nltk.download('stopwords', quiet=True)
nltk.download('wordnet', quiet=True)
nltk.download('punkt', quiet=True)
nltk.download('punkt_tab', quiet=True)

lemmatizer = WordNetLemmatizer()
stop_words = set(stopwords.words('english'))

# These words are important for threat detection - don't remove them
KEEP_WORDS = {
    "not", "no", "against", "attack", "threat", "bomb", "weapon",
    "kill", "armed", "danger", "urgent", "critical", "explosive"
}
stop_words = stop_words - KEEP_WORDS

def clean_text(text):
    # Lowercase
    text = text.lower()
    # Remove special characters but keep spaces
    text = re.sub(r'[^a-zA-Z\s]', '', text)
    # Remove extra spaces
    text = re.sub(r'\s+', ' ', text).strip()
    # Tokenize
    tokens = text.split()
    # Remove stopwords and lemmatize
    tokens = [lemmatizer.lemmatize(t) for t in tokens if t not in stop_words]
    return ' '.join(tokens)

def preprocess_dataset(input_path, output_path):
    print("=" * 50)
    print("TEXT CLEANING - Module 3")
    print("=" * 50)

    df = pd.read_csv(input_path)
    print(f"\nLoaded {len(df)} reports")

    # Clean text
    print("\nCleaning text...")
    df['cleaned_text'] = df['report_text'].apply(clean_text)

    # Text length features
    df['word_count'] = df['report_text'].apply(lambda x: len(x.split()))
    df['char_count'] = df['report_text'].apply(len)

    # Save
    df.to_csv(output_path, index=False)
    print(f"\nCleaned data saved to: {output_path}")
    print(f"Total records: {len(df)}")
    print("\nSample cleaned text:")
    print(df[['report_text', 'cleaned_text', 'threat_level']].head(3).to_string())
    return df

if __name__ == "__main__":
    preprocess_dataset(
        "data/raw/threat_reports.csv",
        "data/processed/cleaned_reports.csv"
    )