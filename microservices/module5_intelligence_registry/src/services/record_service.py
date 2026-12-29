import sqlite3
import json
import os

class RegistryService:
    def __init__(self, db_path):
        self.db_path = db_path

    def _get_connection(self):
        return sqlite3.connect(self.db_path)

    def add_record(self, record):
        conn = self._get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute('''
                INSERT INTO criminal_records (offender_id, name, age, gender, city, primary_crime)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (record['offender_id'], record['name'], record['age'], record['gender'], record['city'], record['primary_crime']))
            conn.commit()
            return True
        except Exception as e:
            print(f"Error adding record: {e}")
            return False
        finally:
            conn.close()

    def search_records(self, query=None):
        conn = self._get_connection()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        if query:
            cursor.execute("SELECT * FROM criminal_records WHERE name LIKE ? OR offender_id LIKE ? OR city LIKE ?", 
                           (f'%{query}%', f'%{query}%', f'%{query}%'))
        else:
            cursor.execute("SELECT * FROM criminal_records")
        
        rows = cursor.fetchall()
        conn.close()
        return [dict(row) for row in rows]

    def get_dossier(self, offender_id):
        conn = self._get_connection()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        
        cursor.execute("SELECT * FROM criminal_records WHERE offender_id = ?", (offender_id,))
        record = cursor.fetchone()
        
        if not record:
            conn.close()
            return None
            
        dossier = dict(record)
        
        cursor.execute("SELECT * FROM arrests WHERE offender_id = ?", (offender_id,))
        dossier['arrests'] = [dict(row) for row in cursor.fetchall()]
        
        cursor.execute("SELECT * FROM convictions WHERE offender_id = ?", (offender_id,))
        dossier['convictions'] = [dict(row) for row in cursor.fetchall()]
        
        conn.close()
        return dossier

class AuditService:
    def __init__(self, db_path):
        self.db_path = db_path

    def log_action(self, user_id, action, details):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)", 
                       (user_id, action, details))
        conn.commit()
        conn.close()
