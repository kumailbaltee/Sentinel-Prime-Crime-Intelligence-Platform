import pandas as pd
import numpy as np
import os
import random

def generate_profiler_data():
    num_rows = 1500
    data = []
    
    crime_types_pool = ['Theft', 'Assault', 'Robbery', 'Cybercrime', 'Vehicle Theft', 'Kidnapping', 'Fraud', 'Murder']
    
    for i in range(1, num_rows + 1):
        age = random.randint(18, 65)
        gender = random.choice(['Male', 'Male', 'Male', 'Female'])  # skewed
        prior_offenses = np.random.poisson(2)
        if prior_offenses > 15: prior_offenses = 15
        
        num_crimes = max(1, prior_offenses)
        crimes = random.sample(crime_types_pool, min(num_crimes, len(crime_types_pool)))
        crime_types = ','.join(crimes)
        
        time_between = random.randint(30, 1800) if prior_offenses > 0 else 0
        sentence_served = random.randint(0, 120)
        
        has_gang = 1 if random.random() < 0.2 else 0
        drug_related = 1 if random.random() < 0.3 else 0
        violence_history = 1 if ('Assault' in crimes or 'Murder' in crimes or random.random() < 0.25) else 0
        
        # Risk factors logic
        risk_score = 0
        if prior_offenses > 2: risk_score += 2
        if prior_offenses > 5: risk_score += 3
        if age < 25 and has_gang: risk_score += 4
        if violence_history: risk_score += 3
        if drug_related: risk_score += 2
        
        if sentence_served > 60: risk_score -= 1  # slightly lower risk
        
        # Normalize to probability
        prob = 1 / (1 + np.exp(-(risk_score - 5))) 
        reoffended = 1 if random.random() < prob else 0
        
        data.append({
            'offender_id': i,
            'age': age,
            'gender': gender,
            'prior_offenses': prior_offenses,
            'crime_types': crime_types,
            'time_between_offenses_days': time_between,
            'sentence_served_months': sentence_served,
            'has_gang_affiliation': has_gang,
            'drug_related': drug_related,
            'violence_history': violence_history,
            'reoffended': reoffended
        })
        
    df = pd.DataFrame(data)
    
    dir_name = os.path.dirname(__file__)
    os.makedirs(dir_name, exist_ok=True)
    df.to_csv(os.path.join(dir_name, 'offender_data.csv'), index=False)
    print(f"Generated {num_rows} offender records.")

if __name__ == '__main__':
    generate_profiler_data()
