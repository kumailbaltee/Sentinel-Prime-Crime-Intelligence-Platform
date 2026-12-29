import pandas as pd
import numpy as np
from sklearn.cluster import DBSCAN
import os

def detect_hotspots(input_path, output_path):
    print(f"🔥 Detecting hotspots from {input_path}...")
    
    if not os.path.exists(input_path):
        print(f"❌ Error: {input_path} not found.")
        return

    df = pd.read_csv(input_path)
    
    # Extract coordinates
    coords = df[['latitude', 'longitude']].values
    
    # DBSCAN Clustering
    # eps is the distance between points (approx 500m in degrees)
    # min_samples is the minimum number of crimes to be considered a hotspot
    kms_per_radian = 6371.0088
    epsilon = 0.5 / kms_per_radian
    
    db = DBSCAN(eps=epsilon, min_samples=5, algorithm='ball_tree', metric='haversine').fit(np.radians(coords))
    
    df['hotspot_id'] = db.labels_
    
    # Filter only hotspots (label != -1)
    hotspots = df[df['hotspot_id'] != -1]
    
    print(f"✅ Detected {len(hotspots['hotspot_id'].unique())} hotspots.")
    
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    hotspots.to_csv(output_path, index=False)
    return hotspots

if __name__ == "__main__":
    detect_hotspots(
        "data/outputs/predictions.csv",
        "data/outputs/hotspots_detected.csv"
    )
