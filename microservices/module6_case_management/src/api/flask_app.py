from flask import Flask, jsonify, request
from flask_cors import CORS
import os
import sqlite3
from config import CONFIG
from src.services.case_service import CaseService, ReportGenerator
from src.database.case_db import init_db
from datetime import datetime

app = Flask(__name__)
CORS(app)

# Ensure DB exists
init_db(CONFIG["DB_PATH"])

case_service = CaseService(CONFIG["DB_PATH"])

@app.route('/api/cases', methods=['GET'])
def get_cases():
    cases = case_service.get_cases()
    return jsonify(cases)

@app.route('/api/cases', methods=['POST'])
def create_case():
    data = request.json
    # Generate case ID if not provided
    case_id = data.get('case_id')
    if not case_id:
        timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
        case_id = f"{CONFIG['CASE_ID_PREFIX']}-{timestamp}"
    
    success = case_service.register_case(
        case_id,
        data.get('title'),
        data.get('description'),
        data.get('status', 'Open'),
        data.get('officer_assigned'),
        data.get('priority', 'Medium')
    )
    
    if success:
        return jsonify({"message": "Case registered", "case_id": case_id}), 201
    return jsonify({"error": "Failed to register case"}), 400

@app.route('/api/cases/<case_id>/report', methods=['GET'])
def get_report(case_id):
    cases = case_service.get_cases()
    case = next((c for c in cases if c['case_id'] == case_id), None)
    if case:
        report = ReportGenerator.generate_summary(case)
        return jsonify({"report": report})
    return jsonify({"error": "Case not found"}), 404

@app.route('/api/cases/<case_id>/evidence', methods=['GET'])
def get_evidence(case_id):
    evidence = case_service.get_evidence(case_id)
    return jsonify(evidence)

@app.route('/api/cases/<case_id>/evidence', methods=['POST'])
def add_evidence(case_id):
    data = request.json
    success = case_service.add_evidence(
        case_id,
        data.get('evidence_type', 'Document'),
        data.get('description', ''),
        data.get('file_path', '')
    )
    if success:
        return jsonify({"message": "Evidence linked successfully"}), 201
    return jsonify({"error": "Failed to link evidence"}), 400

@app.route('/api/cases/<case_id>/timeline', methods=['GET'])
def get_timeline(case_id):
    timeline = case_service.get_timeline(case_id)
    return jsonify(timeline)

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy", "module": "Case & Investigation Management"})

if __name__ == '__main__':
    # Seed data if empty
    if not case_service.get_cases():
        case_service.register_case(
            "FIR-2026-0001", "Bank Heist Investigation", 
            "Large scale robbery at Central Bank.", "Active", "Hamza Ali", "Critical"
        )
    app.run(port=5005, debug=True)
