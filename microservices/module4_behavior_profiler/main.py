import os
import sys
import subprocess

def run_pipeline():
    print("="*60)
    print("SENTINEL PRIME - MODULE 4")
    print("Criminal Behavior Profiler - Pipeline")
    print("="*60)

    env = os.environ.copy()
    env["PYTHONPATH"] = os.getcwd()

    # 1. Generate Data
    print("\n[1/4] Generating sample offender data...")
    subprocess.run([sys.executable, "src/preprocessing/profiler_data.py"], env=env)

    # 2. Train Model
    print("\n[2/4] Training risk scoring model...")
    subprocess.run([sys.executable, "src/models/risk_scorer.py"], env=env)

    # 3. Generate Network Map
    print("\n[3/4] Generating criminal association network...")
    subprocess.run([sys.executable, "src/visualization/network_graph.py"], env=env)

    # 4. Start API Info
    print("\n[4/4] Pipeline completed successfully!")
    print("\nOutputs generated:")
    print(" - data/sample/offenders.json")
    print(" - models_saved/risk_rf_model.pkl")
    print(" - data/outputs/criminal_network.html")
    
    print("\nTo start the API server, run:")
    print(" python src/api/flask_app.py")
    print("="*60)

if __name__ == "__main__":
    run_pipeline()
