from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import os
import sys
import json
import jwt
from functools import wraps

# Add parent directory to path to allow importing from other subfolders
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from visualization.report_generator import generate_intelligence_report
from prediction.classify_threat import classify_report
from nlp.entity_extractor import extract_entities
from nlp.keyword_detector import calculate_keyword_score
from visualization.entity_network import generate_network_html

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
JWT_SECRET = os.environ.get('JWT_SECRET')
if not JWT_SECRET:
    raise RuntimeError('JWT_SECRET must be set in the environment (same value as the API server).')

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')
        if token and token.startswith('Bearer '):
            token = token.split(' ')[1]
        
        if not token:
            return jsonify({'success': False, 'message': 'Token missing'}), 401
        try:
            jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        except:
            return jsonify({'success': False, 'message': 'Invalid token'}), 401
        return f(*args, **kwargs)
    return decorated

@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy', 
        'module': 'Threat Intelligence Analyzer (Module 3)',
        'capabilities': ['NLTK-NER', 'Transformer-BERT', 'Pattern-Recognition']
    })

@app.route('/analyze', methods=['POST'])
@token_required
def analyze_report():
    try:
        data = request.json
        text = data.get('text', '')
        use_bert = data.get('use_bert', False) # Allow user to choose BERT
        
        if not text:
            return jsonify({'success': False, 'message': 'No text provided'}), 400

        # 1. Enhanced NLP Pipeline
        classification = classify_report(text, use_transformer=use_bert)
        entities = extract_entities(text)
        keyword_score, keywords_found = calculate_keyword_score(text)

        # 2. Build relationships
        relationships = []
        threat = classification['threat_level']
        
        persons = entities['persons']
        orgs = entities['organizations']
        locations = entities['locations']

        for person in persons:
            for org in orgs:
                relationships.append({'source': person, 'target': org, 'type': 'PERSON_ORG', 'threat': threat, 'count': 1})
            for loc in locations:
                relationships.append({'source': person, 'target': loc, 'type': 'PERSON_LOC', 'threat': threat, 'count': 1})
        for org in orgs:
            for loc in locations:
                relationships.append({'source': org, 'target': loc, 'type': 'ORG_LOC', 'threat': threat, 'count': 1})

        # 3. Visualization
        graph_filename = f"temp_graph_{hash(text) % 10000}.html"
        graph_path = os.path.join(BASE_DIR, 'data/outputs', graph_filename)
        os.makedirs(os.path.dirname(graph_path), exist_ok=True)
        generate_network_html(relationships, graph_path, entities=entities)

        base_url = request.host_url.rstrip('/')
        return jsonify({
            'success': True,
            'analysis': {
                'threat_level': threat,
                'confidence': classification['confidence'],
                'engine': classification.get('engine', 'Unknown'),
                'keywords': keywords_found,
                'entities': entities,
                'graph_url': f"{base_url}/get-graph/{graph_filename}"
            }
        })
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/patterns', methods=['GET'])
@token_required
def get_patterns():
    try:
        path = os.path.join(BASE_DIR, 'data/outputs/behavioral_patterns.json')
        if not os.path.exists(path):
            return jsonify({'success': False, 'message': 'Pattern data not found. Run pipeline first.'}), 404
        
        with open(path, 'r') as f:
            data = json.load(f)
        
        return jsonify({
            'success': True,
            'recurring_threats': data.get('recurring_threat_patterns', []),
            'top_cities': data.get('top_cities', {}),
            'active_orgs': data.get('active_organizations', {})
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/get-graph/<filename>', methods=['GET'])
def get_graph(filename):
    path = os.path.join(BASE_DIR, 'data/outputs', filename)
    if os.path.exists(path):
        return send_file(path)
    return jsonify({'success': False, 'message': 'Graph not found'}), 404

@app.route('/generate-report', methods=['GET'])
@token_required
def trigger_report():
    try:
        patterns_path = os.path.join(BASE_DIR, 'data/outputs/behavioral_patterns.json')
        if not os.path.exists(patterns_path):
            with open(patterns_path, 'w') as f:
                json.dump({"total_reports_analyzed": 0, "active_organizations": {}, "top_cities": {}}, f)
        
        generate_intelligence_report(
            patterns_path,
            os.path.join(BASE_DIR, 'data/outputs/intelligence_report.html')
        )
        return jsonify({'success': True, 'message': 'Report generated successfully', 'path': 'data/outputs/intelligence_report.html'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/trends', methods=['GET'])
@token_required
def get_trends():
    try:
        path = os.path.join(BASE_DIR, 'data/outputs/behavioral_patterns.json')
        if not os.path.exists(path):
            return jsonify({'success': False, 'message': 'Trends not found'}), 404
        with open(path, 'r') as f:
            patterns = json.load(f)
        return jsonify({'success': True, 'trends': patterns})
    except:
        return jsonify({'success': False, 'message': 'Error loading trends'}), 500

@app.route('/download-report', methods=['GET'])
@token_required
def download_report():
    path = os.path.join(BASE_DIR, 'data/outputs/intelligence_report.html')
    if os.path.exists(path):
        return send_file(path, as_attachment=True)
    return jsonify({'success': False, 'message': 'Report not found'}), 404

if __name__ == '__main__':
    print("=" * 60)
    print("   SENTINEL PRIME - MODULE 3 API (ENHANCED)")
    print("   Port: 5002 | Status: ACTIVE")
    print("   NLP: NLTK + Transformers Enabled")
    print("=" * 60)
    app.run(host='0.0.0.0', port=5002, debug=False)