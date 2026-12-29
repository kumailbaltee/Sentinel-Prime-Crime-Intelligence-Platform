# src/visualization/risk_dashboard.py
# Code #13: Risk Dashboard - Static dashboard

import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import os

print("="*60)
print("CODE #13: RISK DASHBOARD")
print("="*60)

df = pd.read_csv("data/raw/module2_crime_forecast_data.csv")

os.makedirs("data/outputs", exist_ok=True)

# Create dashboard with subplots
fig, axes = plt.subplots(2, 2, figsize=(14, 10))

# 1. Risk distribution
risk_counts = df['risk_category'].value_counts()
colors = {'Critical': 'darkred', 'High': 'red', 'Medium': 'orange', 'Low': 'green'}
risk_colors = [colors.get(cat, 'gray') for cat in risk_counts.index]
axes[0, 0].bar(risk_counts.index, risk_counts.values, color=risk_colors)
axes[0, 0].set_title('Risk Category Distribution')
axes[0, 0].set_xlabel('Risk Level')
axes[0, 0].set_ylabel('Number of Crimes')

# 2. Risk by city
city_risk = df.groupby('city')['risk_score'].mean().sort_values()
axes[0, 1].barh(city_risk.index, city_risk.values, color='coral')
axes[0, 1].set_title('Average Risk Score by City')
axes[0, 1].set_xlabel('Risk Score')

# 3. Risk by hour
hourly_risk = df.groupby('hour')['risk_score'].mean()
axes[1, 0].plot(hourly_risk.index, hourly_risk.values, marker='o', color='red')
axes[1, 0].set_title('Risk Score by Hour of Day')
axes[1, 0].set_xlabel('Hour')
axes[1, 0].set_ylabel('Average Risk Score')

# 4. Risk by crime type
crime_risk = df.groupby('crime_type')['risk_score'].mean().sort_values()
axes[1, 1].barh(crime_risk.index, crime_risk.values, color='purple')
axes[1, 1].set_title('Risk Score by Crime Type')
axes[1, 1].set_xlabel('Risk Score')

plt.tight_layout()
plt.savefig("data/outputs/risk_dashboard.png", dpi=150)
plt.close()

print(" Risk dashboard saved to: data/outputs/risk_dashboard.png")
print("\nDashboard shows:")
print("   - Risk category distribution")
print("   - Risk by city")
print("   - Risk by hour")
print("   - Risk by crime type")