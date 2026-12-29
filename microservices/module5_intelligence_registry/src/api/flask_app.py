from flask import Flask, jsonify, request
from flask_cors import CORS
import os
import sqlite3
from config import CONFIG
from src.services.record_service import RegistryService, AuditService
from src.database.registry_db import init_db

app = Flask(__name__)
CORS(app)

# Ensure DB exists
init_db(CONFIG["DB_PATH"])

registry_service = RegistryService(CONFIG["DB_PATH"])
audit_service = AuditService(CONFIG["DB_PATH"])

@app.route('/api/registry/records', methods=['GET'])
def get_records():
    query = request.args.get('q')
    records = registry_service.search_records(query)
    return jsonify(records)

@app.route('/api/registry/records', methods=['POST'])
def add_record():
    data = request.json
    if registry_service.add_record(data):
        audit_service.log_action("system", "ADD_RECORD", f"Added record for {data.get('name')}")
        return jsonify({"message": "Record added successfully"}), 201
    return jsonify({"error": "Failed to add record"}), 400

@app.route('/api/registry/records/<offender_id>/dossier', methods=['GET'])
def get_dossier(offender_id):
    dossier = registry_service.get_dossier(offender_id)
    if dossier:
        audit_service.log_action("system", "VIEW_DOSSIER", f"Viewed full dossier for {offender_id}")
        return jsonify(dossier)
    return jsonify({"error": "Record not found"}), 404

@app.route('/api/registry/audit', methods=['GET'])
def get_audit():
    conn = sqlite3.connect(CONFIG["DB_PATH"])
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 50")
    logs = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return jsonify(logs)

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy", "module": "Criminal Intelligence Registry"})

if __name__ == '__main__':
    # Seed some data if empty
    if not registry_service.search_records():
        registry_service.add_record({
            "offender_id": "OFF-1001", "name": "Ahmed Khan", "age": 34, 
            "gender": "Male", "city": "Lahore", "primary_crime": "Theft"
        })
        registry_service.add_record({
            "offender_id": "OFF-1002", "name": "Sana Malik", "age": 28, 
            "gender": "Female", "city": "Karachi", "primary_crime": "Fraud"
        })

    app.run(port=5004, debug=True)
