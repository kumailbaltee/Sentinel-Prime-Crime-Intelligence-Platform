import pandas as pd
import numpy as np
import random
from datetime import datetime, timedelta
import os

random.seed(42)
np.random.seed(42)

def generate_crime_data(num_rows=5000):
    districts = {
        'Lahore':     {'lat': 31.5204, 'lng': 74.3587, 'risk': 0.68},
        'Karachi':    {'lat': 24.8607, 'lng': 67.0011, 'risk': 0.72},
        'Rawalpindi': {'lat': 33.5651, 'lng': 73.0169, 'risk': 0.55},
        'Islamabad':  {'lat': 33.6844, 'lng': 73.0479, 'risk': 0.28},
        'Faisalabad': {'lat': 31.4504, 'lng': 73.1350, 'risk': 0.50},
        'Peshawar':   {'lat': 34.0151, 'lng': 71.5249, 'risk': 0.65},
        'Quetta':     {'lat': 30.1798, 'lng': 66.9750, 'risk': 0.62},
        'Multan':     {'lat': 30.1575, 'lng': 71.5249, 'risk': 0.40}
    }

    crime_types = [
        'Theft', 'Assault', 'Robbery', 'Cybercrime',
        'Vehicle Theft', 'Kidnapping', 'Fraud', 'Murder'
    ]
    times_of_day = ['Morning', 'Afternoon', 'Evening', 'Night']

    # Time-of-day modifiers
    time_modifier = {
        'Morning': -0.12,
        'Afternoon': 0.00,
        'Evening': +0.08,
        'Night': +0.16
    }

    # Crime-type rarity modifiers (rare crimes reduce prob so they don't dominate)
    crime_modifier = {
        'Theft': +0.05,
        'Assault': +0.02,
        'Robbery': -0.08,
        'Cybercrime': -0.02,
        'Vehicle Theft': +0.04,
        'Kidnapping': -0.15,
        'Fraud': +0.03,
        'Murder': -0.20
    }

    start_date = datetime(2023, 1, 1)
    data = []

    for _ in range(num_rows):
        district   = random.choice(list(districts.keys()))
        crime_type = random.choice(crime_types)
        days_offset = random.randint(0, 730)
        date       = start_date + timedelta(days=days_offset)
        time_of_day = random.choice(times_of_day)

        prob = districts[district]['risk']
        prob += time_modifier[time_of_day]
        prob += crime_modifier[crime_type]
        if date.weekday() >= 5:   # weekend slight increase
            prob += 0.04

        # Clamp strictly to [0.05, 0.92] so neither class is degenerate
        prob = max(0.05, min(0.92, prob))
        crime_occurred = 1 if random.random() < prob else 0

        lat = districts[district]['lat'] + random.uniform(-0.10, 0.10)
        lng = districts[district]['lng'] + random.uniform(-0.10, 0.10)

        data.append({
            'district':       district,
            'crime_type':     crime_type,
            'date':           date.strftime('%Y-%m-%d'),
            'time_of_day':    time_of_day,
            'day_of_week':    date.strftime('%A'),
            'month':          date.month,
            'latitude':       round(lat, 6),
            'longitude':      round(lng, 6),
            'crime_occurred': crime_occurred
        })

    df = pd.DataFrame(data)
    output_path = os.path.join(os.path.dirname(__file__), 'crime_data.csv')
    df.to_csv(output_path, index=False)
    print(f"Generated {num_rows} rows -> {output_path}")
    print(f"Class distribution:\n{df['crime_occurred'].value_counts()}")

if __name__ == "__main__":
    generate_crime_data()
