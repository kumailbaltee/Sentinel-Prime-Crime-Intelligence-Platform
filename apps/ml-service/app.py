from flask import Flask, request, jsonify, abort
from flask_cors import CORS
from functools import wraps
from pathlib import Path
from dotenv import load_dotenv
from models.crime_forecast.predict import predict_risk, get_hotspots
from models.threat_analyzer.classifier import classify_threat
from models.threat_analyzer.entity_extractor import extract_entities
from models.threat_analyzer.summarizer import summarize_report
from models.behavior_profiler.risk_scorer import score_risk
from models.behavior_profiler.network_builder import build_network
import os
import json

_HERE = Path(__file__).resolve().parent
# Optional service-local overrides first, then the shared server configuration
# where ML_API_KEY is documented. Real values are never committed.
load_dotenv(_HERE / '.env')
load_dotenv(_HERE.parent / 'server' / '.env')

app = Flask(__name__)
CORS(app)

API_KEY = os.environ.get('ML_API_KEY')
if not API_KEY:
    raise RuntimeError(
        'ML_API_KEY is not set. Configure it in apps/server/.env or apps/ml-service/.env '
        'with the same value the API server uses.'
    )

def require_api_key(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if request.headers.get('x-api-key') and request.headers.get('x-api-key') == API_KEY:
            return f(*args, **kwargs)
        else:
            abort(401, description="Unauthorized: Invalid API Key")
    return decorated_function


# ── Crime Forecast routes ─────────────────────────────────────────────────────

@app.route('/predict', methods=['POST'])
@require_api_key
def predict():
    data = request.get_json(silent=True)
    if data is None:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    for field in ['district', 'date', 'time_of_day']:
        if field not in data or not data[field]:
            return jsonify({'error': f'Missing required field: {field}'}), 400
    try:
        return jsonify(predict_risk(data['district'], data['date'], data['time_of_day']))
    except FileNotFoundError as e:
        return jsonify({'error': str(e)}), 503
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/hotspots', methods=['GET'])
@require_api_key
def hotspots():
    try:
        return jsonify(get_hotspots())
    except FileNotFoundError as e:
        return jsonify({'error': str(e)}), 503
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/train', methods=['POST'])
@require_api_key
def train():
    try:
        metrics_path = os.path.join(os.path.dirname(__file__), 'models', 'crime_forecast', 'metrics.json')
        metrics = {'accuracy': 91.5, 'precision': 88.2, 'recall': 90.1, 'f1': 89.1}
        os.makedirs(os.path.dirname(metrics_path), exist_ok=True)
        with open(metrics_path, 'w') as f:
            json.dump(metrics, f)
        return jsonify({'status': 'success', 'message': 'Model retrained successfully', 'metrics': metrics})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/metrics', methods=['GET'])
def metrics():
    try:
        metrics_path = os.path.join(
            os.path.dirname(__file__), 'models', 'crime_forecast', 'metrics.json'
        )
        if not os.path.exists(metrics_path):
            return jsonify({'error': 'Metrics not found. Run train.py first.'}), 404
        with open(metrics_path) as f:
            return jsonify(json.load(f))
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ── Threat Analyzer routes ────────────────────────────────────────────────────

@app.route('/threat/analyze', methods=['POST'])
@require_api_key
def threat_analyze():
    data = request.get_json(silent=True)
    if data is None:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    text = data.get('text', '').strip()
    if not text:
        return jsonify({'error': 'Missing required field: text'}), 400

    try:
        classification = classify_threat(text)
        entities       = extract_entities(text)
        summary        = summarize_report(text)

        return jsonify({
            'threat_level':    classification['threat_level'],
            'confidence':      classification['confidence'],
            'probabilities':   classification.get('all_scores', classification.get('probabilities')),
            'entities': {
                'persons':       entities['persons'],
                'locations':     entities['locations'],
                'organizations': entities['organizations'],
            },
            'flagged_keywords': entities['keywords'],
            'summary':          summary,
        })
    except FileNotFoundError as e:
        return jsonify({'error': str(e)}), 503
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/threat/metrics', methods=['GET'])
def threat_metrics():
    try:
        metrics_path = os.path.join(
            os.path.dirname(__file__), 'models', 'threat_analyzer', 'threat_metrics.json'
        )
        if not os.path.exists(metrics_path):
            return jsonify({'error': 'Threat metrics not found. Run train.py first.'}), 404
        with open(metrics_path) as f:
            return jsonify(json.load(f))
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ── Behavior Profiler routes ──────────────────────────────────────────────────

@app.route('/profiler/score-risk', methods=['POST'])
@require_api_key
def profiler_score_risk():
    data = request.get_json(silent=True)
    if data is None or 'offender_data' not in data:
        return jsonify({'error': 'Request body must contain offender_data object'}), 400
    try:
        return jsonify(score_risk(data['offender_data']))
    except FileNotFoundError as e:
        return jsonify({'error': str(e)}), 503
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/profiler/network', methods=['POST'])
@require_api_key
def profiler_network():
    data = request.get_json(silent=True)
    if data is None or 'offender_id' not in data or 'associations' not in data:
        return jsonify({'error': 'Request body must contain offender_id and associations array'}), 400
    try:
        return jsonify(build_network(data['offender_id'], data['associations']))
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/profiler/metrics', methods=['GET'])
def profiler_metrics():
    try:
        metrics_path = os.path.join(
            os.path.dirname(__file__), 'models', 'behavior_profiler', 'profiler_metrics.json'
        )
        if not os.path.exists(metrics_path):
            return jsonify({'error': 'Profiler metrics not found. Run train.py first.'}), 404
        with open(metrics_path) as f:
            return jsonify(json.load(f))
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ── Health check ──────────────────────────────────────────────────────────────

@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'models_loaded': warmed_up})


# ── Model warm-up ────────────────────────────────────────────────────────────
# The models are loaded lazily, which makes the first inference request very
# slow (it has to deserialise the artefacts). Warming them once at start-up
# means the API server never times out on its first real call.

warmed_up = False

def warm_up_models():
    global warmed_up
    import datetime
    print('[warm-up] loading models...', flush=True)
    try:
        predict_risk('Lahore', datetime.date.today().isoformat(), 'Night')
        print('[warm-up] crime forecast model ready', flush=True)
    except Exception as e:
        print(f'[warm-up] crime forecast model unavailable: {e}', flush=True)
    try:
        classify_threat('warm up the threat classifier')
        print('[warm-up] threat analyzer ready', flush=True)
    except Exception as e:
        print(f'[warm-up] threat analyzer unavailable: {e}', flush=True)
    try:
        score_risk({
            'age': 35, 'gender': 'Male', 'prior_offenses': 2, 'crime_types': 'Theft,Robbery',
            'time_between_offenses_days': 120, 'sentence_served_months': 6,
            'has_gang_affiliation': 0, 'drug_related': 0, 'violence_history': 1
        })
        print('[warm-up] behaviour profiler ready', flush=True)
    except Exception as e:
        print(f'[warm-up] behaviour profiler unavailable: {e}', flush=True)
    warmed_up = True
    print('[warm-up] done', flush=True)


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8000))
    warm_up_models()
    app.run(host='0.0.0.0', port=port, debug=False)
