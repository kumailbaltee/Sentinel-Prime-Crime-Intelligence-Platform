import pandas as pd
import re

print("=" * 60)
print("CODE #4: KEYWORD DETECTOR - Module 3")
print("=" * 60)

# ============================================================
# Suspicious keywords by category
# ============================================================
KEYWORDS = {
    "weapons": [
        "weapon", "gun", "pistol", "rifle", "explosive", "bomb",
        "grenade", "ammunition", "arms", "cache", "firearm"
    ],
    "violence": [
        "attack", "assault", "kill", "murder", "shoot", "blast",
        "bombing", "suicide", "assassination", "threat", "armed"
    ],
    "drugs": [
        "narcotics", "drug", "trafficking", "smuggling", "cartel",
        "heroin", "cocaine", "contraband", "dealer"
    ],
    "terrorism": [
        "terrorist", "militant", "extremist", "jihad", "sleeper",
        "cell", "radicalized", "insurgent", "sabotage"
    ],
    "crime": [
        "kidnapping", "extortion", "robbery", "theft", "gang",
        "syndicate", "organized", "criminal", "fugitive"
    ]
}

# ============================================================
# Detect keywords in text
# ============================================================
def detect_keywords(text):
    text_lower = text.lower()
    found = {}
    total_count = 0

    for category, words in KEYWORDS.items():
        matches = []
        for word in words:
            if re.search(r'\b' + word + r'\b', text_lower):
                matches.append(word)
        if matches:
            found[category] = matches
            total_count += len(matches)

    return found, total_count

# ============================================================
# Calculate threat score based on keywords
# ============================================================
def calculate_keyword_score(text):
    found, total_count = detect_keywords(text)

    score = 0
    # Terrorism keywords = highest weight
    score += len(found.get("terrorism", [])) * 4
    score += len(found.get("weapons", [])) * 3
    score += len(found.get("violence", [])) * 2
    score += len(found.get("drugs", [])) * 2
    score += len(found.get("crime", [])) * 1

    return score, found

# ============================================================
# Process full dataset
# ============================================================
def process_dataset(input_path, output_path):
    df = pd.read_csv(input_path)
    print(f"\nProcessing {len(df)} reports for keyword detection...")

    scores = []
    keyword_hits = []

    for i, row in df.iterrows():
        score, found = calculate_keyword_score(row['report_text'])
        scores.append(score)
        # Flatten found keywords
        all_found = []
        for words in found.values():
            all_found.extend(words)
        keyword_hits.append(", ".join(all_found))

    df['keyword_score'] = scores
    df['keywords_found'] = keyword_hits

    df.to_csv(output_path, index=False)
    print(f"Saved: {output_path}")

    # Summary
    print(f"\nKeyword Score Summary:")
    print(f"  Average score: {df['keyword_score'].mean():.2f}")
    print(f"  Max score: {df['keyword_score'].max()}")
    print(f"  Min score: {df['keyword_score'].min()}")
    print(f"\nScore by threat level:")
    print(df.groupby('threat_level')['keyword_score'].mean().round(2))

    return df

# ============================================================
# Test on single report
# ============================================================
def test_detector():
    sample = """
    URGENT: Active terrorist cell planning suicide bombing at Karachi marketplace.
    Armed militants with explosive cache identified. Assassination of senior official
    also suspected. Narcotics trafficking linked to the same criminal network.
    """
    print("\nTest Report:")
    print(sample.strip())
    score, found = calculate_keyword_score(sample)
    print(f"\nKeyword Score: {score}")
    print("Keywords Found:")
    for category, words in found.items():
        print(f"  {category.upper()}: {words}")

if __name__ == "__main__":
    test_detector()
    print("\n" + "=" * 60)
    process_dataset(
        "data/processed/reports_with_entities.csv",
        "data/processed/reports_with_keywords.csv"
    )
    print("\nKeyword detection complete!")