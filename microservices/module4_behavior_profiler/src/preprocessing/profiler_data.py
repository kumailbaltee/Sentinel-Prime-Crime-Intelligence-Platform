import json
import os
import random
from datetime import datetime, timedelta

def generate_sample_data(output_path):
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    offenders = []
    names = ["Ahmed Khan", "Ali Raza", "Zainab Bibi", "Omar Farooq", "Sana Malik", "Hamza Sheikh", "Bilal Ahmed", "Sara Gul"]
    crimes = ["Theft", "Burglary", "Assault", "Drug Possession", "Cyber Crime", "Fraud"]
    cities = ["Lahore", "Karachi", "Islamabad", "Faisalabad", "Rawalpindi"]
    
    for i in range(1, 51):
        num_priors = random.randint(0, 10)
        age = random.randint(18, 60)
        
        # Logic for risk: more priors + younger age = higher risk (generally)
        risk_score = min(0.95, (num_priors * 0.08) + (max(0, 40 - age) * 0.01) + random.uniform(-0.1, 0.1))
        risk_score = max(0.05, risk_score)
        
        # Timeline logic
        timeline = []
        for _ in range(random.randint(2, 5)):
            days_ago = random.randint(1, 1000)
            date_str = (datetime.now() - timedelta(days=days_ago)).strftime("%Y-%m-%d")
            timeline.append({
                "date": date_str,
                "event": random.choice(["Arrested", "Spotted with known associate", "Questioned", "Released on Bail", "Court Hearing"]),
                "details": f"Location: {random.choice(cities)}"
            })
        timeline.sort(key=lambda x: x["date"], reverse=True)

        offender = {
            "offender_id": f"OFF-{1000+i}",
            "name": random.choice(names),
            "age": age,
            "gender": random.choice(["Male", "Female"]),
            "city": random.choice(cities),
            "primary_crime": random.choice(crimes),
            "prior_convictions": num_priors,
            "last_offense_date": (datetime.now() - timedelta(days=random.randint(30, 1000))).strftime("%Y-%m-%d"),
            "risk_score_historical": round(risk_score, 2),
            "associations": [f"OFF-{1000+random.randint(1, 50)}" for _ in range(random.randint(0, 3))],
            "activity_timeline": timeline
        }
        # Remove self-association
        offender["associations"] = [a for a in offender["associations"] if a != offender["offender_id"]]
        offenders.append(offender)
    
    with open(output_path, "w") as f:
        json.dump(offenders, f, indent=4)
    
    print(f"Generated {len(offenders)} sample records at {output_path}")

if __name__ == "__main__":
    from config import CONFIG
    generate_sample_data(CONFIG["RAW_DATA"])
