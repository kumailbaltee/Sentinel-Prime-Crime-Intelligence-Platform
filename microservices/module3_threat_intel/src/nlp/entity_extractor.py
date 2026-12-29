import spacy
import pandas as pd
import nltk
from nltk.tokenize import word_tokenize
from nltk.tag import pos_tag
from nltk.chunk import ne_chunk

# NLTK downloads
nltk.download('punkt', quiet=True)
nltk.download('punkt_tab', quiet=True)
nltk.download('averaged_perceptron_tagger', quiet=True)
nltk.download('averaged_perceptron_tagger_eng', quiet=True)
nltk.download('maxent_ne_chunker', quiet=True)
nltk.download('maxent_ne_chunker_tab', quiet=True)
nltk.download('words', quiet=True)

print("=" * 60)
print("CODE #3: ENHANCED ENTITY EXTRACTOR - Module 3")
print("=" * 60)

# Load spaCy model
try:
    nlp = spacy.load("en_core_web_sm")
except OSError:
    print("Downloading spaCy model 'en_core_web_sm'...")
    from spacy.cli import download
    download("en_core_web_sm")
    nlp = spacy.load("en_core_web_sm")

# ============================================================
# NLTK-based Entity Extraction
# ============================================================
def extract_entities_nltk(text):
    tokens = word_tokenize(text)
    tags = pos_tag(tokens)
    chunks = ne_chunk(tags)
    
    entities = {
        "persons": [],
        "organizations": [],
        "locations": []
    }
    
    for chunk in chunks:
        if hasattr(chunk, 'label'):
            label = chunk.label()
            name = " ".join([c[0] for c in chunk])
            if label == 'PERSON':
                entities["persons"].append(name)
            elif label == 'ORGANIZATION':
                entities["organizations"].append(name)
            elif label in ['GPE', 'LOCATION']:
                entities["locations"].append(name)
                
    return entities

# ============================================================
# Entity extraction function (Ensemble)
# ============================================================
def extract_entities(text):
    # 1. spaCy Extraction
    doc = nlp(text)
    entities = {
        "persons": [],
        "organizations": [],
        "locations": [],
        "dates": [],
        "others": []
    }

    for ent in doc.ents:
        if ent.label_ == "PERSON":
            entities["persons"].append(ent.text)
        elif ent.label_ == "ORG":
            entities["organizations"].append(ent.text)
        elif ent.label_ in ["GPE", "LOC"]:
            entities["locations"].append(ent.text)
        elif ent.label_ == "DATE":
            entities["dates"].append(ent.text)
        else:
            entities["others"].append(ent.text)

    # 2. NLTK Extraction (Augmentation)
    nltk_entities = extract_entities_nltk(text)
    entities["persons"].extend(nltk_entities["persons"])
    entities["organizations"].extend(nltk_entities["organizations"])
    entities["locations"].extend(nltk_entities["locations"])

    # Remove duplicates and clean up
    for key in entities:
        entities[key] = list(set([e.strip() for e in entities[key] if len(e.strip()) > 1]))

    return entities

# ============================================================
# Process full dataset
# ============================================================
def process_dataset(input_path, output_path):
    df = pd.read_csv(input_path)
    print(f"\nProcessing {len(df)} reports for entity extraction...")

    persons_list = []
    orgs_list = []
    locations_list = []

    for i, row in df.iterrows():
        entities = extract_entities(str(row['report_text']))
        persons_list.append(", ".join(entities["persons"]))
        orgs_list.append(", ".join(entities["organizations"]))
        locations_list.append(", ".join(entities["locations"]))

        if (i + 1) % 100 == 0:
            print(f"  Processed {i + 1}/{len(df)} reports...")

    df['extracted_persons'] = persons_list
    df['extracted_orgs'] = orgs_list
    df['extracted_locations'] = locations_list

    df.to_csv(output_path, index=False)
    print(f"\nSaved: {output_path}")
    return df

# ============================================================
# Test on single report
# ============================================================
def test_extractor():
    sample = """
    Credible threat intelligence received indicating planned attack on Karachi 
    infrastructure. Armed militant group believed to have entered from border area. 
    Suspect identified as Ahmed Khan. Believed to have links with Al-Badar Network. 
    Military and police joint operation launched in Islamabad.
    """
    print("\nTest Report:")
    print(sample.strip())
    print("\nExtracted Entities (Ensemble NLTK + spaCy):")
    entities = extract_entities(sample)
    for key, values in entities.items():
        if values:
            print(f"  {key.upper()}: {values}")

if __name__ == "__main__":
    test_extractor()
    print("\n" + "=" * 60)
    input_file = "data/processed/cleaned_reports.csv"
    output_file = "data/processed/reports_with_entities.csv"
    if os.path.exists(input_file):
        process_dataset(input_file, output_file)
        print("\nEntity extraction complete!")
    else:
        print(f"Error: {input_file} not found. Please run preprocessing first.")