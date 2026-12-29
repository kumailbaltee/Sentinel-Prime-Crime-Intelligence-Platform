import sqlite3
from datetime import datetime

class CaseService:
    def __init__(self, db_path):
        self.db_path = db_path

    def _get_connection(self):
        return sqlite3.connect(self.db_path)

    def register_case(self, case_id, title, description, status, officer, priority):
        conn = self._get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute('''
                INSERT INTO cases (case_id, title, description, status, officer_assigned, priority)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (case_id, title, description, status, officer, priority))
            conn.commit()
            return True
        except Exception as e:
            print(f"Error registering case: {e}")
            return False
        finally:
            conn.close()

    def get_cases(self):
        conn = self._get_connection()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM cases ORDER BY created_at DESC")
        rows = cursor.fetchall()
        conn.close()
        return [dict(row) for row in rows]

    def add_evidence(self, case_id, evidence_type, description, file_path=""):
        conn = self._get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute('''
                INSERT INTO evidence (case_id, evidence_type, description, file_path)
                VALUES (?, ?, ?, ?)
            ''', (case_id, evidence_type, description, file_path))
            conn.commit()
            return True
        except Exception as e:
            print(f"Error adding evidence: {e}")
            return False
        finally:
            conn.close()

    def get_evidence(self, case_id):
        conn = self._get_connection()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM evidence WHERE case_id = ?", (case_id,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(row) for row in rows]

    def get_timeline(self, case_id):
        # A mock timeline generator for case milestones
        return [
            {"date": datetime.now().strftime("%Y-%m-%d %H:%M"), "milestone": "Case Registered", "details": "FIR logged in system"},
            {"date": datetime.now().strftime("%Y-%m-%d %H:%M"), "milestone": "Officer Assigned", "details": "Initial investigation started"}
        ]

class ReportGenerator:
    @staticmethod
    def generate_summary(case):
        summary = f"""
=========================================
SENTINEL PRIME - CASE SUMMARY REPORT
=========================================
CASE ID: {case['case_id']}
TITLE: {case['title']}
STATUS: {case['status']}
PRIORITY: {case['priority']}
OFFICER: {case['officer_assigned']}
DATE: {case['created_at']}
-----------------------------------------
DESCRIPTION:
{case['description']}
=========================================
"""
        return summary
