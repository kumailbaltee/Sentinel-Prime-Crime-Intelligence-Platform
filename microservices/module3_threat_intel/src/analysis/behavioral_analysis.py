import pandas as pd
import json
import os
from collections import Counter

def analyze_behavioral_patterns(input_path, output_path):
    print(f"Starting Behavioral Pattern Detection on {input_path}...")
    
    if not os.path.exists(input_path):
        print(f"Error: {input_path} not found.")
        return

    df = pd.read_csv(input_path)
    
    # 1. City-based Threat Frequency
    city_patterns = df['extracted_locations'].str.split(', ').explode().value_counts().head(10).to_dict()
    
    # 2. Organization-based Patterns
    org_patterns = df['extracted_orgs'].str.split(', ').explode().value_counts().head(10).to_dict()
    
    # 3. Recurring Threat Pattern Recognition (Enhanced)
    # Identify entities involved in multiple High/Critical reports
    high_threat_df = df[df['threat_level'].isin(['High', 'Critical'])]
    
    recurring_persons = high_threat_df['extracted_persons'].str.split(', ').explode().dropna()
    recurring_persons = recurring_persons[recurring_persons != ''].value_counts()
    
    recurring_orgs = high_threat_df['extracted_orgs'].str.split(', ').explode().dropna()
    recurring_orgs = recurring_orgs[recurring_orgs != ''].value_counts()
    
    pattern_profiles = []
    for person, count in recurring_persons.head(5).items():
        if count > 1:
            # Find cities associated with this person
            cities = df[df['extracted_persons'].str.contains(str(person), na=False)]['city'].unique().tolist()
            pattern_profiles.append({
                "entity": person,
                "type": "Person",
                "frequency": int(count),
                "threat_level": "High/Critical",
                "associated_cities": cities
            })
            
    for org, count in recurring_orgs.head(5).items():
        if count > 1:
            cities = df[df['extracted_orgs'].str.contains(str(org), na=False)]['city'].unique().tolist()
            pattern_profiles.append({
                "entity": org,
                "type": "Organization",
                "frequency": int(count),
                "threat_level": "High/Critical",
                "associated_cities": cities
            })

    # 4. Time-based Activity
    time_patterns = {}
    if 'date' in df.columns:
        df['date'] = pd.to_datetime(df['date'])
        time_patterns = df['date'].dt.month_name().value_counts().to_dict()

    patterns = {
        "top_cities": city_patterns,
        "active_organizations": org_patterns,
        "recurring_threat_patterns": pattern_profiles,
        "time_distribution": time_patterns,
        "total_reports_analyzed": len(df),
        "high_threat_count": len(high_threat_df)
    }

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, 'w') as f:
        json.dump(patterns, f, indent=4)
    
    print(f"Behavioral patterns and threat profiles saved to {output_path}")
    return patterns

if __name__ == "__main__":
    analyze_behavioral_patterns(
        "data/processed/reports_with_entities.csv",
        "data/outputs/behavioral_patterns.json"
    )

