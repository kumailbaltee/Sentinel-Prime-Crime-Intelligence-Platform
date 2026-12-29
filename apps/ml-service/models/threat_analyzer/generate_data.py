import random
import csv
import os

random.seed(99)

DISTRICTS = ['Lahore', 'Karachi', 'Rawalpindi', 'Islamabad', 'Faisalabad',
             'Peshawar', 'Quetta', 'Multan', 'Hyderabad', 'Sialkot']
AREAS = ['sector 4', 'cantonment area', 'industrial zone', 'port area',
         'railway station', 'university road', 'old city', 'DHA', 'Blue Area',
         'green belt', 'border crossing', 'model town', 'bazaar', 'airport road']
TIMES = ['early morning', 'late at night', 'during evening hours',
         'in the afternoon', 'after midnight', 'at dawn']
OFFICERS = ['Officer Ahmed', 'Inspector Khalid', 'DSP Noman', 'SHO Farhan',
            'Constable Rizwan', 'CI Asad', 'SP Bilal', 'ASP Shahid']
WEAPONS = ['AK-47 rifles', 'improvised explosive devices', 'hand grenades',
           'pistols', 'sniper rifles', 'explosives', 'RPGs']
VEHICLES = ['a white Hilux', 'motorcycles', 'a black Corolla', 'SUVs', 'vans']

LOW_TEMPLATES = [
    "Routine patrol conducted in {district} {area}. No suspicious activity observed. Area clear.",
    "{officer} completed night patrol of {district} {area}. All residents cooperative. No incidents reported.",
    "Scheduled security check at {district} {area}. Gate logs verified. Personnel accounted for. Situation normal.",
    "Community meeting held in {district} {area}. Citizens expressed concerns about street lighting. No threat indicators.",
    "Follow-up visit to {district} {area} after previous week disturbance. Situation fully normalized. No further issues.",
    "Patrol unit swept {district} {area} during {time}. Market stalls checked. No illegal items found.",
    "Vehicle checkpoint established at {district} {area} entry. 47 vehicles inspected. No violations. Log submitted.",
    "CCTV footage reviewed for {district} {area} covering last 72 hours. No suspicious movement detected.",
    "Informant check-in from {district} {area} network. No new intelligence. Everything quiet per source.",
    "Beat constables completed {area} round in {district}. Street vendors registered. No complaints received.",
]

MEDIUM_TEMPLATES = [
    "Informant reports unusual movement of individuals near {district} {area} {time}. Further monitoring recommended.",
    "Locals in {district} {area} report unfamiliar faces visiting the neighborhood repeatedly. Identity verification pending.",
    "Source claims {vehicles} were seen parked outside abandoned warehouse in {district} {area} for several nights.",
    "Anonymous tip received regarding suspected narcotics activity at {district} {area}. Verification in progress.",
    "Social media monitoring flagged posts referencing {district} {area}. Content suggests possible gang coordination.",
    "Three unidentified males observed conducting reconnaissance near {district} government office {time}. License plates noted.",
    "Report from {officer} of increased foot traffic near {district} {area} late hours. Pattern analysis initiated.",
    "Wiretap transcript suggests meetings being organized in {district} area. Participants and purpose unclear. Follow-up required.",
    "Border patrol at {district} crossing noted individual with inconsistent travel documentation. Detained for questioning.",
    "Intelligence cell in {district} reports competing criminal factions showing heightened activity. Potential confrontation possible.",
]

HIGH_TEMPLATES = [
    "Intelligence suggests organized group planning robbery at {district} {area} within 48 hours. {suspects} identified. Immediate surveillance required.",
    "Credible source confirms weapons cache discovered near {district} {area}. {weapons} reported. QRF deployment recommended.",
    "Network intercept reveals planned attack on {district} {area} financial institution. Timing indicates {time} operation.",
    "Three suspects with prior criminal records arrested in {district} {area} possessing {weapons}. Interrogation reveals larger network.",
    "High-value target sighted in {district} {area} moving with armed escort. Subject linked to {count} previous offenses.",
    "Explosive materials detected near {district} {area} checkpoint. EOD team dispatched. {count} kg of material secured.",
    "Armed robbery carried out at {district} {area} bank. {count} suspects fled in {vehicles}. Pursuit teams deployed.",
    "Intelligence report indicates senior gang leader relocated operations to {district} {area}. Enhanced surveillance authorized.",
    "Source inside criminal network confirms imminent shipment of contraband through {district} {area} crossing. Intercept planned.",
    "Organized crime group expanding territory into {district} {area}. Threats issued to rival factions. Violence anticipated.",
]

CRITICAL_TEMPLATES = [
    "Credible threat of armed attack on government installation in {district}. Immediate action required. Known terrorist cell involved.",
    "URGENT: Intelligence confirms active plot to detonate IED near {district} {area}. Device assembly may be complete.",
    "High-confidence report of coordinated multi-team assault planned against {district} law enforcement facility. Classified level threat.",
    "Intercept of encrypted communication reveals assassination plot targeting senior official visiting {district}. Protection detail alerted.",
    "Multiple confirmed sightings of high-value terrorist in {district} {area}. Subject considered armed and extremely dangerous.",
    "CRITICAL: Suicide bomber believed to be in {district} {area}. Source reliability rated A1. Immediate evacuation recommended.",
    "Terrorist cell leader confirmed presence in {district}. Group known for previous attacks. Strike authorization pending.",
    "Explosive vest components seized in {district} safe house. Target believed to be {area} public event. Bomb squad active.",
    "Cross-border terrorist group infiltrated into {district} with {weapons}. Attack on critical infrastructure suspected.",
    "EMERGENCY: Active hostage situation developing in {district} {area}. Gunmen holding civilians. Rapid response team en route.",
]

def fill(template, level):
    suspects = f"{random.randint(2, 8)} suspects"
    count = random.randint(2, 50)
    return template.format(
        district=random.choice(DISTRICTS),
        area=random.choice(AREAS),
        time=random.choice(TIMES),
        officer=random.choice(OFFICERS),
        vehicles=random.choice(VEHICLES),
        weapons=random.choice(WEAPONS),
        suspects=suspects,
        count=count,
    )

def generate_threat_data(num_rows=2000):
    output_path = os.path.join(os.path.dirname(__file__), 'threat_data.csv')
    levels = ['Low', 'Medium', 'High', 'Critical']
    templates_map = {
        'Low': LOW_TEMPLATES,
        'Medium': MEDIUM_TEMPLATES,
        'High': HIGH_TEMPLATES,
        'Critical': CRITICAL_TEMPLATES,
    }
    rows = []
    per_level = num_rows // 4  # 500 each for balanced classes

    for level in levels:
        templates = templates_map[level]
        for i in range(per_level):
            template = templates[i % len(templates)]
            text = fill(template, level)
            # Add some variation in length/structure
            if random.random() < 0.3:
                addendum = random.choice([
                    ' Awaiting further orders.',
                    ' Report filed by duty officer.',
                    ' Situation under review.',
                    ' Chain of command notified.',
                    ' Verified by two independent sources.',
                ])
                text += addendum
            rows.append({'report_text': text, 'threat_level': level})

    random.shuffle(rows)

    with open(output_path, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=['report_text', 'threat_level'])
        writer.writeheader()
        writer.writerows(rows)

    print(f"Generated {len(rows)} rows -> {output_path}")

if __name__ == '__main__':
    generate_threat_data()
