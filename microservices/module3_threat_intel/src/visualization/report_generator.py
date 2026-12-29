import pandas as pd
import json
import os
from datetime import datetime

def generate_intelligence_report(patterns_path, output_path):
    print(f"REPORT: Generating Structured Intelligence Report from {patterns_path}...")
    
    if not os.path.exists(patterns_path):
        print(f"Error: {patterns_path} not found.")
        return

    with open(patterns_path, 'r') as f:
        patterns = json.load(f)

    # HTML Template
    html_content = f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Sentinel Prime - Intelligence Report</title>
        <style>
            body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; color: #333; margin: 0; padding: 40px; }}
            .container {{ max-width: 900px; margin: auto; background: white; padding: 40px; border-radius: 10px; box-shadow: 0 0 20px rgba(0,0,0,0.1); }}
            .header {{ text-align: center; border-bottom: 3px solid #f26207; padding-bottom: 20px; margin-bottom: 30px; }}
            .header h1 {{ color: #1a1a1a; margin: 0; font-size: 32px; }}
            .header p {{ color: #f26207; font-weight: bold; letter-spacing: 2px; }}
            .section {{ margin-bottom: 40px; }}
            .section h2 {{ border-left: 5px solid #f26207; padding-left: 15px; color: #1a1a1a; font-size: 22px; margin-bottom: 20px; }}
            table {{ width: 100%; border-collapse: collapse; margin-top: 10px; }}
            th, td {{ border: 1px solid #ddd; padding: 12px; text-align: left; }}
            th {{ background-color: #f8f8f8; color: #333; }}
            .stats-grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; }}
            .stat-card {{ background: #f9f9f9; padding: 20px; border-radius: 8px; text-align: center; border: 1px solid #eee; }}
            .stat-value {{ font-size: 28px; font-weight: bold; color: #f26207; }}
            .stat-label {{ font-size: 14px; color: #666; text-transform: uppercase; }}
            .footer {{ text-align: center; margin-top: 50px; font-size: 12px; color: #999; border-top: 1px solid #eee; padding-top: 20px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>SENTINEL PRIME</h1>
                <p>INTELLIGENCE SUMMARY REPORT</p>
                <small>Generated on: {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}</small>
            </div>

            <div class="section">
                <h2>1. Executive Summary</h2>
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-value">{patterns.get('total_reports_analyzed', 0)}</div>
                        <div class="stat-label">Total Reports Analyzed</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value">{len(patterns.get('active_organizations', []))}</div>
                        <div class="stat-label">Active Groups Detected</div>
                    </div>
                </div>
                <p style="margin-top: 20px;">
                    This report summarizes the behavioral patterns and entity relationships extracted from 
                    automated OSINT processing. The analysis highlights key areas of concern and active 
                    threat actors.
                </p>
            </div>

            <div class="section">
                <h2>2. Regional Threat Frequency</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Location / City</th>
                            <th>Incident Frequency</th>
                        </tr>
                    </thead>
                    <tbody>
                        {" ".join([f"<tr><td>{city}</td><td>{count}</td></tr>" for city, count in patterns.get('top_cities', {}).items()])}
                    </tbody>
                </table>
            </div>

            <div class="section">
                <h2>3. Active Criminal Organizations</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Organization Name</th>
                            <th>Mention Count</th>
                        </tr>
                    </thead>
                    <tbody>
                        {" ".join([f"<tr><td>{org}</td><td>{count}</td></tr>" for org, count in patterns.get('active_organizations', {}).items()])}
                    </tbody>
                </table>
            </div>

            <div class="footer">
                SENTINEL PRIME - PROPRIETARY INTELLIGENCE SYSTEM<br>
                CONFIDENTIAL - LAW ENFORCEMENT USE ONLY
            </div>
        </div>
    </body>
    </html>
    """

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(html_content)
    
    print(f"SUCCESS: Intelligence report generated at {output_path}")

if __name__ == "__main__":
    generate_intelligence_report(
        "data/outputs/behavioral_patterns.json",
        "data/outputs/intelligence_report.html"
    )
