# src/visualization/heatmap_generator.py
# Code #5: Crime Hotspot Heatmap Generator (FIXED 403 ERROR)

import pandas as pd
import numpy as np
import os
import folium
from folium import plugins
from folium.plugins import HeatMap
import webbrowser

print("="*60)
print("CODE #5: CRIME HOTSPOT HEATMAP GENERATOR")
print("Module 2 - Crime Forecast Engine")
print("="*60)

# ============================================
# STEP 1: Load crime data
# ============================================
print("\n[1] Loading crime data...")

data_path = "data/raw/module2_crime_forecast_data.csv"

if not os.path.exists(data_path):
    print(f"Error: {data_path} not found!")
    exit()

df = pd.read_csv(data_path)
print(f"Loaded {len(df):,} crime records")

# ============================================
# STEP 2: Check for coordinates
# ============================================
print("\n[2] Checking coordinates...")

if 'latitude' not in df.columns or 'longitude' not in df.columns:
    print("Error: Latitude/Longitude columns not found!")
    exit()

df_clean = df.dropna(subset=['latitude', 'longitude'])
print(f"Records with valid coordinates: {len(df_clean):,}")

# ============================================
# STEP 3: Create base map (Using CartoDB - no 403 error)
# ============================================
print("\n[3] Creating base map...")

center_lat = df_clean['latitude'].mean()
center_lon = df_clean['longitude'].mean()

print(f"Map center: {center_lat:.4f}, {center_lon:.4f}")

# Using CartoDB tiles (usually doesn't block)
crime_map = folium.Map(
    location=[center_lat, center_lon],
    zoom_start=12,
    tiles='CartoDB positron',  # This one works!
    control_scale=True
)

# Add alternative tile layer (just in case)
folium.TileLayer('CartoDB dark_matter').add_to(crime_map)

print("Base map created with CartoDB tiles")

# ============================================
# STEP 4: Add crime markers
# ============================================
print("\n[4] Adding crime markers...")

marker_sample_size = min(1500, len(df_clean))
df_markers = df_clean.sample(marker_sample_size, random_state=42)

crime_colors = {
    'theft': 'blue',
    'assault': 'red',
    'burglary': 'darkred',
    'robbery': 'orange',
    'cyber_crime': 'purple',
    'drug_related': 'green'
}

def get_crime_color(crime_type):
    return crime_colors.get(crime_type, 'gray')

marker_count = 0
for idx, row in df_markers.iterrows():
    crime_type = row.get('crime_type', 'unknown')
    color = get_crime_color(crime_type)
    
    popup_text = f"""
    <div style="font-family: Arial; font-size: 12px;">
    <b>Crime Type:</b> {crime_type}<br>
    <b>Hour:</b> {row.get('hour', 'N/A')}<br>
    <b>Risk Score:</b> {row.get('risk_score', 'N/A')}<br>
    <b>City:</b> {row.get('city', 'N/A')}
    </div>
    """
    
    folium.CircleMarker(
        location=[row['latitude'], row['longitude']],
        radius=4,
        popup=folium.Popup(popup_text, max_width=200),
        color=color,
        fill=True,
        fill_opacity=0.6,
        weight=1
    ).add_to(crime_map)
    marker_count += 1

print(f"Added {marker_count} crime markers")

# ============================================
# STEP 5: Create heatmap layer
# ============================================
print("\n[5] Creating heatmap layer...")

heatmap_sample_size = min(8000, len(df_clean))
df_heatmap = df_clean.sample(heatmap_sample_size, random_state=42)

heatmap_data = []
for idx, row in df_heatmap.iterrows():
    intensity = row.get('risk_score', 1)
    if pd.isna(intensity):
        intensity = 1
    if intensity > 0:
        intensity = min(intensity / 100, 1)
    heatmap_data.append([row['latitude'], row['longitude'], intensity])

HeatMap(
    heatmap_data,
    radius=15,
    blur=10,
    min_opacity=0.3,
    max_opacity=0.8,
    gradient={
        0.2: 'blue',
        0.4: 'cyan',
        0.6: 'lime',
        0.8: 'yellow',
        1.0: 'red'
    }
).add_to(crime_map)

print(f"Added heatmap with {len(heatmap_data)} points")

# ============================================
# STEP 6: Add risk zone circles
# ============================================
print("\n[6] Adding risk zone markers...")

if 'risk_score' in df.columns:
    df_clean['lat_rounded'] = df_clean['latitude'].round(3)
    df_clean['lon_rounded'] = df_clean['longitude'].round(3)
    
    risk_by_location = df_clean.groupby(['lat_rounded', 'lon_rounded']).agg({
        'risk_score': 'mean',
        'latitude': 'first',
        'longitude': 'first'
    }).reset_index()
    
    high_risk_zones = risk_by_location[risk_by_location['risk_score'] > 70]
    medium_risk_zones = risk_by_location[(risk_by_location['risk_score'] > 40) & (risk_by_location['risk_score'] <= 70)]
    
    print(f"High risk zones: {len(high_risk_zones)}")
    print(f"Medium risk zones: {len(medium_risk_zones)}")
    
    for idx, row in high_risk_zones.head(30).iterrows():
        folium.Circle(
            location=[row['latitude'], row['longitude']],
            radius=300,
            color='red',
            fill=True,
            fill_opacity=0.2,
            weight=2,
            popup=f"<b>HIGH RISK ZONE</b><br>Risk Score: {row['risk_score']:.1f}"
        ).add_to(crime_map)
    
    for idx, row in medium_risk_zones.head(30).iterrows():
        folium.Circle(
            location=[row['latitude'], row['longitude']],
            radius=200,
            color='orange',
            fill=True,
            fill_opacity=0.15,
            weight=1,
            popup=f"<b>MEDIUM RISK ZONE</b><br>Risk Score: {row['risk_score']:.1f}"
        ).add_to(crime_map)

# ============================================
# STEP 7: Add layer control
# ============================================
folium.LayerControl().add_to(crime_map)

# ============================================
# STEP 8: Save map
# ============================================
print("\n[7] Saving heatmap...")

output_dir = "data/outputs"
os.makedirs(output_dir, exist_ok=True)

map_path = os.path.join(output_dir, "crime_hotspot_map.html")
crime_map.save(map_path)
print(f"Map saved to: {map_path}")

# ============================================
# STEP 9: Generate summary
# ============================================
print("\n[8] Generating summary...")

if 'city' in df.columns:
    crime_stats = df.groupby('city').agg({
        'crime_type': 'count',
        'risk_score': 'mean'
    }).rename(columns={'crime_type': 'total_crimes', 'risk_score': 'avg_risk'})
    crime_stats = crime_stats.sort_values('total_crimes', ascending=False)
    
    print("\n" + "="*50)
    print("CRIME STATISTICS BY CITY")
    print("="*50)
    print(crime_stats.to_string())
    
    stats_path = os.path.join(output_dir, "crime_statistics.csv")
    crime_stats.to_csv(stats_path)

if 'risk_category' in df.columns:
    risk_dist = df['risk_category'].value_counts()
    print("\n" + "="*50)
    print("RISK CATEGORY DISTRIBUTION")
    print("="*50)
    print(risk_dist)

if 'risk_score' in df.columns:
    high_risk_records = df.nlargest(20, 'risk_score')[['latitude', 'longitude', 'risk_score', 'risk_category', 'city', 'crime_type']]
    
    print("\n" + "="*50)
    print("TOP 20 HIGHEST RISK LOCATIONS")
    print("="*50)
    print(high_risk_records.to_string(index=False))
    
    alerts_path = os.path.join(output_dir, "high_risk_alerts.csv")
    high_risk_records.to_csv(alerts_path, index=False)

# ============================================
print("\n" + "="*60)
print("CODE #5 COMPLETE!")
print("="*60)
print("\nOUTPUT FILES:")
print(f"   - {map_path}")
print(f"   - {output_dir}/crime_statistics.csv")
print(f"   - {output_dir}/high_risk_alerts.csv")
print("\n" + "="*60)
print("TO VIEW MAP:")
print(f"   Open in Chrome: {map_path}")
print("="*60)

try:
    webbrowser.open(f"file://{os.path.abspath(map_path)}")
    print("\nMap opened in browser!")
except:
    print(f"\nManually open: {map_path}")