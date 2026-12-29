import os
import sys
import time
import pandas as pd
import joblib
import json

# ANSI Colors for professional look
class Colors:
    HEADER = '\033[95m'
    OKBLUE = '\033[94m'
    OKCYAN = '\033[96m'
    OKGREEN = '\033[92m'
    WARNING = '\033[93m'
    FAIL = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'
    UNDERLINE = '\033[4m'

def clear_screen():
    os.system('cls' if os.name == 'nt' else 'clear')

def print_header(text):
    print(f"\n{Colors.BOLD}{Colors.HEADER}{'='*60}{Colors.ENDC}")
    print(f"{Colors.BOLD}{Colors.HEADER}   {text}{Colors.ENDC}")
    print(f"{Colors.BOLD}{Colors.HEADER}{'='*60}{Colors.ENDC}\n")

def pause():
    input(f"\n{Colors.OKCYAN}[PRESS ENTER TO CONTINUE]{Colors.ENDC}")

# Add parent directory to path to allow importing from src/
sys.path.append(os.path.join(os.getcwd(), 'src'))

def demo_welcome():
    clear_screen()
    print(f"""{Colors.BOLD}{Colors.FAIL}
    ███████╗███████╗███╗   ██╗████████╗██╗███╗   ██╗███████╗██╗     
    ██╔════╝██╔════╝████╗  ██║╚══██╔══╝██║████╗  ██║██╔════╝██║     
    ███████╗█████╗  ██╔██╗ ██║   ██║   ██║██╔██╗ ██║█████╗  ██║     
    ╚════██║██╔══╝  ██║╚██╗██║   ██║   ██║██║╚██╗██║██╔══╝  ██║     
    ███████║███████╗██║ ╚████║   ██║   ██║██║ ╚████║███████╗███████╗
    ╚══════╝╚══════╝╚═╝  ╚═══╝   ╚═╝   ╚═╝╚═╝  ╚═══╝╚══════╝╚══════╝
                                                                    
              ██████╗ ██████╗ ██╗███╗   ███╗███████╗                
              ██╔══██╗██╔══██╗██║████╗ ████║██╔════╝                
              ██████╔╝██████╔╝██║██╔████╔██║█████╗                  
              ██╔═══╝ ██╔══██╗██║██║╚██╔╝██║██╔══╝                  
              ██║     ██║  ██║██║██║ ╚═╝ ██║███████╗                
              ╚═╝     ╚═╝  ╚═╝╚═╝╚═╝     ╚═╝╚══════╝                
    {Colors.ENDC}""")
    print_header("MODULE 3: THREAT INTELLIGENCE ANALYZER")
    print(f"{Colors.BOLD}Features to Demonstrate:{Colors.ENDC}")
    print("1. Automated Report Processing & Entity Extraction")
    print("2. Threat Level Classification (ML & Transformers)")
    print("3. Suspicious Keyword & Phrase Detection")
    print("4. Intelligence Summary & Trend Generation")
    print("5. Recurring Threat Pattern Recognition")
    pause()

def demo_entity_extraction():
    from nlp.entity_extractor import extract_entities
    clear_screen()
    print_header("DEMO 1: ENTITY EXTRACTION (spaCy)")
    
    sample_text = """
    A credible informant reports that a meeting took place at the Pearl Continental Hotel 
    in Karachi. Two individuals, identified as Ali Hassan and a foreign national 
    known as 'The Architect', were discussing plans for a cyber-attack on the 
    National Power Grid. The operation is allegedly funded by the 'Global Shadow Syndicate'.
    """
    
    print(f"{Colors.BOLD}Raw Intelligence Report:{Colors.ENDC}")
    print(f"{Colors.OKBLUE}{sample_text.strip()}{Colors.ENDC}")
    
    print(f"\n{Colors.WARNING}Extracting Entities...{Colors.ENDC}")
    entities = extract_entities(sample_text)
    time.sleep(1)
    
    print(f"\n{Colors.BOLD}Extracted Intelligence Entities:{Colors.ENDC}")
    for key, values in entities.items():
        if values:
            color = Colors.OKGREEN if key in ['persons', 'organizations', 'locations'] else Colors.OKCYAN
            print(f"  {color}{key.upper():<15}: {', '.join(values)}{Colors.ENDC}")
    pause()

def demo_classification():
    from prediction.classify_threat import classify_report
    from nlp.classifier_bert import TransformerClassifier
    clear_screen()
    print_header("DEMO 2: THREAT CLASSIFICATION (ML vs TRANSFORMERS)")
    
    sample_text = "URGENT: Reports of explosive materials found in a suspicious vehicle near the airport. High risk of immediate attack."
    
    print(f"{Colors.BOLD}Processing Report:{Colors.ENDC}")
    print(f"{Colors.OKBLUE}{sample_text}{Colors.ENDC}")
    
    # ML Classification
    print(f"\n{Colors.WARNING}Running Scikit-Learn Model (Random Forest)...{Colors.ENDC}")
    ml_result = classify_report(sample_text)
    time.sleep(1)
    
    # Transformer Classification
    print(f"{Colors.WARNING}Running HuggingFace Transformer (DistilBERT)...{Colors.ENDC}")
    try:
        transformer = TransformerClassifier()
        trans_label, trans_score = transformer.classify(sample_text)
    except:
        trans_label, trans_score = "N/A", 0.0
    
    print(f"\n{Colors.BOLD}Classification Results:{Colors.ENDC}")
    print(f"  {Colors.OKGREEN}Standard ML Result : {Colors.BOLD}{ml_result['threat_level']} (Confidence: {ml_result['confidence']}%){Colors.ENDC}")
    print(f"  {Colors.OKBLUE}Transformer Result : {Colors.BOLD}{trans_label} (Score: {trans_score*100:.2f}%){Colors.ENDC}")
    
    print(f"\n{Colors.OKCYAN}* Note: Transformers use 'Zero-Shot' learning to understand context even for unseen threats.{Colors.ENDC}")
    pause()

def demo_keywords():
    from nlp.keyword_detector import calculate_keyword_score
    clear_screen()
    print_header("DEMO 3: SUSPICIOUS KEYWORD DETECTION")
    
    sample_text = "Security forces intercepted a smuggling attempt of narcotics and illegal weapons at the border. The militant group is heavily armed."
    
    print(f"{Colors.BOLD}Report Text:{Colors.ENDC}")
    print(f"{Colors.OKBLUE}{sample_text}{Colors.ENDC}")
    
    score, keywords = calculate_keyword_score(sample_text)
    
    print(f"\n{Colors.BOLD}Keyword Analysis:{Colors.ENDC}")
    print(f"  Total Threat Score: {Colors.FAIL}{Colors.BOLD}{score}{Colors.ENDC}")
    
    for category, words in keywords.items():
        print(f"  {Colors.WARNING}{category.upper():<15}: {', '.join(words)}{Colors.ENDC}")
    
    pause()

def demo_patterns():
    clear_screen()
    print_header("DEMO 4: RECURRING THREAT PATTERNS")
    
    pattern_file = "data/outputs/behavioral_patterns.json"
    if os.path.exists(pattern_file):
        with open(pattern_file, 'r') as f:
            patterns = json.load(f)
        
        print(f"{Colors.BOLD}Aggregated Pattern Data (from last 800 reports):{Colors.ENDC}")
        
        print(f"\n{Colors.OKGREEN}Top High-Risk Locations:{Colors.ENDC}")
        for city, count in list(patterns.get('top_cities', {}).items())[:5]:
            print(f"  📍 {city:<15}: {count} reports")
            
        print(f"\n{Colors.OKBLUE}Most Active Entities:{Colors.ENDC}")
        for org, count in list(patterns.get('active_organizations', {}).items())[:5]:
            print(f"  🏢 {org:<15}: {count} occurrences")
    else:
        print(f"{Colors.FAIL}Pattern data not found. Please run the pipeline first.{Colors.ENDC}")
    
    pause()

def demo_visuals():
    clear_screen()
    print_header("DEMO 5: INTELLIGENCE REPORTS & VISUALIZATIONS")
    
    print(f"{Colors.BOLD}Module 3 has generated the following intelligence products:{Colors.ENDC}\n")
    
    outputs = [
        ("data/outputs/intelligence_report.html", "Full Intelligence Briefing (HTML)"),
        ("data/outputs/entity_network.html", "Interactive Entity Relationship Graph"),
        ("data/outputs/threat_distribution.png", "Threat Level Breakdown Chart"),
        ("data/outputs/monthly_trends.png", "Temporal Threat Trend Analysis"),
        ("data/outputs/threats_by_city.png", "Geospatial Threat Distribution")
    ]
    
    for path, desc in outputs:
        status = f"{Colors.OKGREEN}[AVAILABLE]{Colors.ENDC}" if os.path.exists(path) else f"{Colors.FAIL}[MISSING]{Colors.ENDC}"
        print(f"  {status} {desc:<40} -> {path}")
    
    print(f"\n{Colors.OKCYAN}These files provide a professional dashboard view for commanders.{Colors.ENDC}")
    pause()

if __name__ == "__main__":
    try:
        demo_welcome()
        demo_entity_extraction()
        demo_classification()
        demo_keywords()
        demo_patterns()
        demo_visuals()
        
        clear_screen()
        print_header("DEMO COMPLETE")
        print(f"{Colors.OKGREEN}The Threat Intelligence Analyzer is fully operational.{Colors.ENDC}")
        print("Ready for deployment to Sentinel Prime Core Platform.")
        print(f"\n{Colors.BOLD}Thank you, Teacher!{Colors.ENDC}")
        print("\n" + "="*60)
    except KeyboardInterrupt:
        print("\nDemo interrupted. Exiting...")
    except Exception as e:
        print(f"\nAn error occurred during the demo: {e}")
