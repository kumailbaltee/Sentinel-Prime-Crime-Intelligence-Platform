import pandas as pd
import random
from datetime import datetime, timedelta

random.seed(42)

# ============================================================
# Pakistan cities
# ============================================================
CITIES = [
    "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Peshawar",
    "Quetta", "Multan", "Faisalabad", "Hyderabad", "Sialkot"
]

# ============================================================
# Threat report templates
# ============================================================
LOW_REPORTS = [
    "A suspicious individual was observed near the market area in {city}. Local police conducted a routine check and found no illegal items. The person was questioned and released.",
    "Minor disturbance reported at {city} bus terminal. Individuals involved in verbal altercation were separated by security personnel. No injuries reported.",
    "Unverified tip received about possible theft activity in {city} residential area. Patrol units deployed for increased surveillance.",
    "Graffiti found on government building walls in {city}. CCTV footage being reviewed to identify the individuals responsible.",
    "Noise complaint received from {city} market area regarding unauthorized gathering. Community police officer dispersed the crowd peacefully.",
    "A suspicious parked vehicle was reported near {city} police station. Vehicle checked and found to be abandoned by its owner.",
    "Petty theft reported at {city} bazaar. Shop owner filed complaint. Investigation underway, no major threat identified.",
    "Unknown individuals distributing pamphlets in {city} without permission. Materials collected for review by authorities.",
    "Minor road altercation between two vehicles in {city} cantonment area. Traffic police resolved the matter on spot.",
    "Complaint filed about suspicious movement near {city} school premises. Security guard confirmed no threat found.",
]

MEDIUM_REPORTS = [
    "Intelligence reports suggest a group of {count} individuals meeting regularly in {city} outskirts. Suspected links to narcotics distribution network. Surveillance operation initiated.",
    "Credible source reports that weapons cache may be hidden in {city} warehouse district. Search operation planned for next 48 hours. Armed police units on standby.",
    "Multiple snatching incidents reported across {city} in the past week. Pattern analysis suggests organized criminal group operating in the area.",
    "Intercepted communication indicates planned robbery targeting {city} branch of National Bank. Branch managers notified. Police deployed for protection.",
    "Informant reports drug trafficking activity near {city} railway station. Undercover officers deployed. Three suspects under observation.",
    "Threat received against {city} district court judge. Protection detail assigned. Threat origin under investigation by special branch.",
    "Gang rivalry escalating in {city} Zone 4 area. Two rival groups identified. Preventive arrests being considered by law enforcement.",
    "Vehicle theft ring suspected to be operating in {city} and surrounding districts. Stolen vehicles being tracked. Coordination with neighboring district police underway.",
    "Extortion calls reported by multiple business owners in {city} commercial area. Mobile numbers traced. Suspects believed to be operating from outside the city.",
    "Intelligence indicates possible smuggling operation through {city} check post. Customs and police coordination meeting scheduled.",
]

HIGH_REPORTS = [
    "Credible threat intelligence received indicating planned attack on {city} infrastructure. High alert declared. Bomb disposal unit deployed. All entry points sealed.",
    "Armed militant group of {count} members believed to have entered {city} from border area. Military and police joint operation launched. Curfew imposed in sensitive zones.",
    "Intelligence confirms kidnapping ring actively operating in {city}. Three victims confirmed missing. Special task force formed. Families under police protection.",
    "Reliable source confirms arms smuggling shipment arriving at {city} within 72 hours. Navy and police coordinated interception operation in final planning stage.",
    "Organized criminal network linked to international drug cartel identified operating in {city}. Multiple safe houses located. Simultaneous raid operation being planned.",
    "Assassination threat against senior government official visiting {city}. Route changed. Sniper teams deployed. All public events cancelled.",
    "Explosive device found near {city} power grid installation. Bomb disposal squad called. Area evacuated. Terrorism suspected, investigation launched.",
    "Intelligence report confirms human trafficking network using {city} as transit point. Multiple victims identified. Joint operation with Interpol underway.",
]

CRITICAL_REPORTS = [
    "URGENT: Active terrorist cell of {count} members planning suicide bombing at {city} crowded marketplace during peak hours. Immediate evacuation ordered. Army called in.",
    "CRITICAL: Confirmed intelligence of coordinated attack planned in {city} targeting multiple government buildings simultaneously. National security committee convened. Shoot on sight orders issued.",
    "EXTREME ALERT: Biological threat detected in {city} water supply. Samples testing positive for contamination. Emergency services activated. WHO notified. City wide emergency declared.",
    "CRITICAL: High value target confirmed in {city}. Multiple armed escorts spotted. Intelligence suggests imminent assassination attempt on federal minister. NSC briefed.",
    "URGENT: Large cache of explosives discovered in {city} storage facility enough to destroy multiple city blocks. Army EOD team dispatched. Entire district evacuated immediately.",
    "CRITICAL: Credible intelligence confirms sleeper cell activation in {city}. Coordinated attacks on police stations planned within 24 hours. Emergency response protocol activated.",
]

# ============================================================
# Entity names for reports
# ============================================================
PERSON_NAMES = [
    "Ahmed Khan", "Muhammad Ali", "Zubair Hassan", "Tariq Mehmood",
    "Bilal Akhtar", "Usman Raza", "Kamran Sheikh", "Faisal Nawaz",
    "Imran Butt", "Shahid Malik", "Adnan Qureshi", "Rizwan Ahmed"
]

ORGANIZATIONS = [
    "Al-Badar Network", "Crime Syndicate X", "Northern Alliance Group",
    "Black Market Ring", "Shadow Cartel", "Underground Network",
    "Militant Cell 7", "Trafficking Ring Alpha", "Arms Dealer Network"
]

KEYWORDS = [
    "weapons", "explosives", "attack", "threat", "militant",
    "smuggling", "narcotics", "kidnapping", "assassination", "bombing"
]

# ============================================================
# Generate dataset
# ============================================================
def generate_reports(n=800):
    records = []
    start_date = datetime(2024, 1, 1)

    threat_levels = ["Low", "Medium", "High", "Critical"]
    templates = {
        "Low": LOW_REPORTS,
        "Medium": MEDIUM_REPORTS,
        "High": HIGH_REPORTS,
        "Critical": CRITICAL_REPORTS
    }
    # Distribution: Low=35%, Medium=35%, High=20%, Critical=10%
    weights = [0.35, 0.35, 0.20, 0.10]

    for i in range(n):
        threat_level = random.choices(threat_levels, weights=weights)[0]
        template = random.choice(templates[threat_level])
        city = random.choice(CITIES)
        count = random.randint(3, 15)
        report_text = template.format(city=city, count=count)

        # Add entity names to some reports
        if random.random() > 0.5:
            person = random.choice(PERSON_NAMES)
            report_text += f" Suspect identified as {person}."

        if random.random() > 0.6:
            org = random.choice(ORGANIZATIONS)
            report_text += f" Believed to have links with {org}."

        # Random date
        days_offset = random.randint(0, 365)
        report_date = start_date + timedelta(days=days_offset)

        records.append({
            "report_id": f"RPT-{1000 + i}",
            "report_text": report_text,
            "threat_level": threat_level,
            "city": city,
            "date": report_date.strftime("%Y-%m-%d"),
            "source": random.choice(["Field Agent", "Informant", "Surveillance", "Intercept", "Public Tip"]),
        })

    df = pd.DataFrame(records)
    df.to_csv("data/raw/threat_reports.csv", index=False)
    print(f"Dataset generated: {len(df)} reports")
    print(df["threat_level"].value_counts())
    return df

if __name__ == "__main__":
    generate_reports(800)