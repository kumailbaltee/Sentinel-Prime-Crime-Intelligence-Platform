import os
import sys
import subprocess

def run_pipeline():
    print("="*60)
    print("SENTINEL PRIME - MODULE 6")
    print("Case & Investigation Management - Pipeline")
    print("="*60)

    env = os.environ.copy()
    env["PYTHONPATH"] = os.getcwd()

    # 1. Init DB
    print("\n[1/2] Initializing Case Management Database...")
    subprocess.run([sys.executable, "src/database/case_db.py"], env=env)

    # 2. Start API Info
    print("\n[2/2] Pipeline completed successfully!")
    print("\nOutputs generated:")
    print(" - data/cases.db (SQLite)")
    
    print("\nTo start the API server, run:")
    print(" python src/api/flask_app.py")
    print("="*60)

if __name__ == "__main__":
    run_pipeline()
