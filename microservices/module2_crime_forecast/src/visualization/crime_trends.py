# src/visualization/crime_trends.py
# Code #12: Crime Trends Visualization

import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import os

print("="*60)
print("CODE #12: CRIME TRENDS ANALYSIS")
print("="*60)

df = pd.read_csv("data/raw/module2_crime_forecast_data.csv")

# Create output directory
os.makedirs("data/outputs", exist_ok=True)

# 1. Crime by hour
plt.figure(figsize=(12, 6))
hourly_crimes = df['hour'].value_counts().sort_index()
plt.bar(hourly_crimes.index, hourly_crimes.values, color='red', alpha=0.7)
plt.title('Crime Distribution by Hour of Day')
plt.xlabel('Hour')
plt.ylabel('Number of Crimes')
plt.savefig("data/outputs/crime_by_hour.png")
plt.close()
print(" Crime by hour chart saved")

# 2. Crime by day of week
plt.figure(figsize=(10, 5))
days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
daily_crimes = df['day_of_week'].value_counts().sort_index()
plt.bar(days, daily_crimes.values, color='blue', alpha=0.7)
plt.title('Crime Distribution by Day of Week')
plt.xlabel('Day')
plt.ylabel('Number of Crimes')
plt.savefig("data/outputs/crime_by_day.png")
plt.close()
print(" Crime by day chart saved")

# 3. Crime by month
plt.figure(figsize=(12, 5))
monthly_crimes = df['month'].value_counts().sort_index()
plt.plot(monthly_crimes.index, monthly_crimes.values, marker='o', color='green')
plt.title('Crime Trends by Month')
plt.xlabel('Month')
plt.ylabel('Number of Crimes')
plt.savefig("data/outputs/crime_by_month.png")
plt.close()
print(" Crime by month chart saved")

print("\n All trend charts saved to data/outputs/")