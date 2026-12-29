import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import seaborn as sns
import os

print("=" * 60)
print("CODE #6: THREAT VISUALIZER - Module 3")
print("=" * 60)

os.makedirs("data/outputs", exist_ok=True)

# Colors for threat levels
COLORS = {
    "Low": "#2ecc71",
    "Medium": "#f39c12",
    "High": "#e67e22",
    "Critical": "#e74c3c"
}

# ============================================================
# Chart 1: Threat Level Distribution (Pie Chart)
# ============================================================
def plot_threat_distribution(df):
    print("\n[1] Plotting threat level distribution...")
    counts = df['threat_level'].value_counts()
    order = ["Low", "Medium", "High", "Critical"]
    counts = counts.reindex(order)
    colors = [COLORS[c] for c in order]

    fig, ax = plt.subplots(figsize=(8, 6))
    wedges, texts, autotexts = ax.pie(
        counts,
        labels=counts.index,
        autopct='%1.1f%%',
        colors=colors,
        startangle=90,
        textprops={'fontsize': 12}
    )
    for autotext in autotexts:
        autotext.set_fontsize(11)
        autotext.set_fontweight('bold')

    ax.set_title('Threat Level Distribution\nSentinel Prime - Module 3',
                 fontsize=14, fontweight='bold', pad=20)
    plt.tight_layout()
    plt.savefig("data/outputs/threat_distribution.png", dpi=150)
    plt.close()
    print("Saved: data/outputs/threat_distribution.png")

# ============================================================
# Chart 2: Threats by City (Bar Chart)
# ============================================================
def plot_threats_by_city(df):
    print("\n[2] Plotting threats by city...")
    city_threat = df.groupby(['city', 'threat_level']).size().unstack(fill_value=0)
    order = ["Low", "Medium", "High", "Critical"]
    city_threat = city_threat.reindex(columns=order, fill_value=0)
    colors = [COLORS[c] for c in order]

    fig, ax = plt.subplots(figsize=(12, 6))
    city_threat.plot(kind='bar', ax=ax, color=colors, width=0.8, edgecolor='white')

    ax.set_title('Threat Reports by City\nSentinel Prime - Module 3',
                 fontsize=14, fontweight='bold')
    ax.set_xlabel('City', fontsize=12)
    ax.set_ylabel('Number of Reports', fontsize=12)
    ax.legend(title='Threat Level', fontsize=10)
    ax.tick_params(axis='x', rotation=45)
    ax.grid(axis='y', alpha=0.3)

    plt.tight_layout()
    plt.savefig("data/outputs/threats_by_city.png", dpi=150)
    plt.close()
    print("Saved: data/outputs/threats_by_city.png")

# ============================================================
# Chart 3: Keyword Score by Threat Level (Box Plot)
# ============================================================
def plot_keyword_scores(df):
    print("\n[3] Plotting keyword scores...")
    order = ["Low", "Medium", "High", "Critical"]
    colors = [COLORS[c] for c in order]

    fig, ax = plt.subplots(figsize=(9, 6))
    data_to_plot = [df[df['threat_level'] == level]['keyword_score'].values
                    for level in order]

    bp = ax.boxplot(data_to_plot, labels=order, patch_artist=True,
                    medianprops=dict(color='black', linewidth=2))
    for patch, color in zip(bp['boxes'], colors):
        patch.set_facecolor(color)
        patch.set_alpha(0.7)

    ax.set_title('Keyword Score Distribution by Threat Level\nSentinel Prime - Module 3',
                 fontsize=14, fontweight='bold')
    ax.set_xlabel('Threat Level', fontsize=12)
    ax.set_ylabel('Keyword Score', fontsize=12)
    ax.grid(axis='y', alpha=0.3)

    plt.tight_layout()
    plt.savefig("data/outputs/keyword_scores.png", dpi=150)
    plt.close()
    print("Saved: data/outputs/keyword_scores.png")

# ============================================================
# Chart 4: Monthly Threat Trends (Line Chart)
# ============================================================
def plot_monthly_trends(df):
    print("\n[4] Plotting monthly trends...")
    df['date'] = pd.to_datetime(df['date'])
    df['month'] = df['date'].dt.strftime('%b')
    month_order = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                   'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

    monthly = df.groupby(['month', 'threat_level']).size().unstack(fill_value=0)
    monthly = monthly.reindex(month_order)
    order = ["Low", "Medium", "High", "Critical"]
    monthly = monthly.reindex(columns=order, fill_value=0)

    fig, ax = plt.subplots(figsize=(12, 6))
    for level in order:
        ax.plot(monthly.index, monthly[level],
                marker='o', label=level,
                color=COLORS[level], linewidth=2.5, markersize=6)

    ax.set_title('Monthly Threat Trends\nSentinel Prime - Module 3',
                 fontsize=14, fontweight='bold')
    ax.set_xlabel('Month', fontsize=12)
    ax.set_ylabel('Number of Reports', fontsize=12)
    ax.legend(title='Threat Level', fontsize=10)
    ax.grid(alpha=0.3)

    plt.tight_layout()
    plt.savefig("data/outputs/monthly_trends.png", dpi=150)
    plt.close()
    print("Saved: data/outputs/monthly_trends.png")

# ============================================================
# Chart 5: Source Distribution (Bar Chart)
# ============================================================
def plot_source_distribution(df):
    print("\n[5] Plotting source distribution...")
    source_counts = df['source'].value_counts()

    fig, ax = plt.subplots(figsize=(9, 5))
    bars = ax.bar(source_counts.index, source_counts.values,
                  color='#3498db', edgecolor='white', width=0.6)

    for bar, val in zip(bars, source_counts.values):
        ax.text(bar.get_x() + bar.get_width() / 2,
                bar.get_height() + 2,
                str(val), ha='center', fontsize=11, fontweight='bold')

    ax.set_title('Intelligence Reports by Source\nSentinel Prime - Module 3',
                 fontsize=14, fontweight='bold')
    ax.set_xlabel('Source', fontsize=12)
    ax.set_ylabel('Number of Reports', fontsize=12)
    ax.grid(axis='y', alpha=0.3)

    plt.tight_layout()
    plt.savefig("data/outputs/source_distribution.png", dpi=150)
    plt.close()
    print("Saved: data/outputs/source_distribution.png")

# ============================================================
# Main
# ============================================================
if __name__ == "__main__":
    df = pd.read_csv("data/outputs/predictions.csv")
    print(f"\nLoaded {len(df)} predictions")

    plot_threat_distribution(df)
    plot_threats_by_city(df)
    plot_keyword_scores(df)
    plot_monthly_trends(df)
    plot_source_distribution(df)

    print("\n" + "=" * 60)
    print("ALL CHARTS SAVED!")
    print("=" * 60)