import sqlite3
import os

def init_db(db_path):
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Criminal Records Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS criminal_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        offender_id TEXT UNIQUE,
        name TEXT,
        age INTEGER,
        gender TEXT,
        city TEXT,
        primary_crime TEXT,
        status TEXT DEFAULT 'Active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Linkage: Arrests
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS arrests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        offender_id TEXT,
        arrest_date TEXT,
        arresting_officer TEXT,
        location TEXT,
        FOREIGN KEY (offender_id) REFERENCES criminal_records(offender_id)
    )
    ''')

    # Linkage: Convictions
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS convictions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        offender_id TEXT,
        conviction_date TEXT,
        offense TEXT,
        sentence TEXT,
        FOREIGN KEY (offender_id) REFERENCES criminal_records(offender_id)
    )
    ''')
    
    # Audit Logs Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT,
        action TEXT,
        details TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    ''')
    
    conn.commit()
    conn.close()
    print(f"Database initialized at {db_path}")

if __name__ == "__main__":
    from config import CONFIG
    init_db(CONFIG["DB_PATH"])
