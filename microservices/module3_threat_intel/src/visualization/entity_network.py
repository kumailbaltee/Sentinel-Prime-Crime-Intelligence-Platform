import pandas as pd
import json
import os
from collections import defaultdict

print("=" * 60)
print("CODE #8: ENTITY RELATIONSHIP MAPPING - Module 3")
print("=" * 60)

# ============================================================
# Build relationships between entities
# ============================================================
def build_relationships(df):
    print("\n[1] Building entity relationships...")
    
    relationships = []
    person_org = defaultdict(int)
    person_location = defaultdict(int)
    org_location = defaultdict(int)

    for _, row in df.iterrows():
        persons = [p.strip() for p in str(row.get('extracted_persons', '')).split(',') if p.strip() and p != 'nan']
        orgs = [o.strip() for o in str(row.get('extracted_orgs', '')).split(',') if o.strip() and o != 'nan']
        locations = [l.strip() for l in str(row.get('extracted_locations', '')).split(',') if l.strip() and l != 'nan']
        threat = row.get('threat_level', 'Low')

        # Person - Organization links
        for person in persons:
            for org in orgs:
                person_org[(person, org, threat)] += 1

        # Person - Location links
        for person in persons:
            for loc in locations:
                person_location[(person, loc, threat)] += 1

        # Org - Location links
        for org in orgs:
            for loc in locations:
                org_location[(org, loc, threat)] += 1

    # Convert to list
    for (src, tgt, threat), count in person_org.items():
        relationships.append({
            'source': src, 'target': tgt,
            'type': 'PERSON_ORG', 'threat': threat, 'count': count
        })
    for (src, tgt, threat), count in person_location.items():
        relationships.append({
            'source': src, 'target': tgt,
            'type': 'PERSON_LOC', 'threat': threat, 'count': count
        })
    for (src, tgt, threat), count in org_location.items():
        relationships.append({
            'source': src, 'target': tgt,
            'type': 'ORG_LOC', 'threat': threat, 'count': count
        })

    print(f"Total relationships found: {len(relationships)}")
    return relationships

# ============================================================
# Generate HTML network graph
# ============================================================
def generate_network_html(relationships, output_path, entities=None):
    print("\n[2] Generating interactive network graph...")

    # Get unique nodes
    nodes = {}
    
    # 1. Add nodes from entities (if provided)
    if entities:
        for person in entities.get('persons', []):
            nodes[person] = 'person'
        for org in entities.get('organizations', []):
            nodes[org] = 'org'
        for loc in entities.get('locations', []):
            nodes[loc] = 'location'
            
    # 2. Add nodes from relationships (for backward compatibility and missing entities)
    for rel in relationships:
        src = rel['source']
        tgt = rel['target']
        rel_type = rel['type']

        if src not in nodes:
            if rel_type == 'PERSON_ORG' or rel_type == 'PERSON_LOC':
                nodes[src] = 'person'
            else:
                nodes[src] = 'org'

        if tgt not in nodes:
            if rel_type == 'PERSON_ORG':
                nodes[tgt] = 'org'
            elif rel_type == 'PERSON_LOC' or rel_type == 'ORG_LOC':
                nodes[tgt] = 'location'

    # Color mapping
    node_colors = {
        'person': '#e74c3c',
        'org': '#3498db',
        'location': '#2ecc71'
    }

    threat_colors = {
        'Critical': '#e74c3c',
        'High': '#e67e22',
        'Medium': '#f39c12',
        'Low': '#2ecc71'
    }

    # Build nodes and edges for vis.js
    nodes_data = []
    for i, (name, ntype) in enumerate(nodes.items()):
        nodes_data.append({
            'id': i,
            'label': name,
            'color': node_colors[ntype],
            'type': ntype,
            'size': 20 if ntype == 'person' else 15
        })

    node_index = {name: i for i, name in enumerate(nodes.keys())}

    edges_data = []
    for i, rel in enumerate(relationships[:100]):  # Limit to 100 edges
        src_id = node_index.get(rel['source'])
        tgt_id = node_index.get(rel['target'])
        if src_id is not None and tgt_id is not None:
            edges_data.append({
                'id': i,
                'from': src_id,
                'to': tgt_id,
                'color': threat_colors.get(rel['threat'], '#999'),
                'width': rel['count'] + 1,
                'title': f"Threat: {rel['threat']} | Count: {rel['count']}"
            })

    # Generate HTML
    html = f"""<!DOCTYPE html>
<html>
<head>
    <title>Sentinel Prime - Entity Relationship Network</title>
    <script src="https://unpkg.com/vis-network/standalone/umd/vis-network.min.js"></script>
    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}
        body {{ background: #0a0a0a; color: #fff; font-family: Arial, sans-serif; }}
        #header {{ background: #111; padding: 20px 30px; border-bottom: 1px solid #222; }}
        #header h1 {{ color: #e74c3c; font-size: 22px; letter-spacing: 3px; }}
        #header p {{ color: #888; font-size: 12px; margin-top: 5px; }}
        #legend {{ 
            position: absolute; top: 100px; right: 20px; 
            background: #111; padding: 15px; border-radius: 8px;
            border: 1px solid #222; z-index: 100;
        }}
        #legend h3 {{ color: #fff; font-size: 12px; margin-bottom: 10px; letter-spacing: 1px; }}
        .legend-item {{ display: flex; align-items: center; gap: 8px; margin: 6px 0; font-size: 11px; color: #ccc; }}
        .legend-dot {{ width: 12px; height: 12px; border-radius: 50%; }}
        #network {{ width: 100%; height: calc(100vh - 80px); }}
        #stats {{
            position: absolute; bottom: 20px; left: 20px;
            background: #111; padding: 15px; border-radius: 8px;
            border: 1px solid #222;
        }}
        #stats p {{ font-size: 12px; color: #888; margin: 3px 0; }}
        #stats span {{ color: #e74c3c; font-weight: bold; }}
    </style>
</head>
<body>
    <div id="header">
        <h1>🛡️ SENTINEL PRIME — ENTITY RELATIONSHIP NETWORK</h1>
        <p>Module 3: Threat Intelligence Analyzer — Entity Mapping</p>
    </div>

    <div id="legend">
        <h3>NODE TYPES</h3>
        <div class="legend-item"><div class="legend-dot" style="background:#e74c3c"></div> Person</div>
        <div class="legend-item"><div class="legend-dot" style="background:#3498db"></div> Organization</div>
        <div class="legend-item"><div class="legend-dot" style="background:#2ecc71"></div> Location</div>
        <h3 style="margin-top:12px">THREAT LEVEL</h3>
        <div class="legend-item"><div class="legend-dot" style="background:#e74c3c"></div> Critical</div>
        <div class="legend-item"><div class="legend-dot" style="background:#e67e22"></div> High</div>
        <div class="legend-item"><div class="legend-dot" style="background:#f39c12"></div> Medium</div>
        <div class="legend-item"><div class="legend-dot" style="background:#2ecc71"></div> Low</div>
    </div>

    <div id="stats">
        <p>Total Nodes: <span>{len(nodes_data)}</span></p>
        <p>Total Edges: <span>{len(edges_data)}</span></p>
        <p>Relationships: <span>{len(relationships)}</span></p>
    </div>

    <div id="network"></div>

    <script>
        var nodes = new vis.DataSet({json.dumps(nodes_data)});
        var edges = new vis.DataSet({json.dumps(edges_data)});

        var container = document.getElementById('network');
        var data = {{ nodes: nodes, edges: edges }};
        var options = {{
            nodes: {{
                shape: 'dot',
                font: {{ color: '#ffffff', size: 12 }},
                borderWidth: 2
            }},
            edges: {{
                smooth: {{ type: 'continuous' }},
                arrows: {{ to: {{ enabled: true, scaleFactor: 0.5 }} }}
            }},
            physics: {{
                stabilization: true,
                barnesHut: {{
                    gravitationalConstant: -3000,
                    springLength: 150
                }}
            }},
            interaction: {{
                hover: true,
                tooltipDelay: 100
            }}
        }};

        var network = new vis.Network(container, data, options);
    </script>
</body>
</html>"""

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(html)
    print(f"Saved: {output_path}")

# ============================================================
# Main
# ============================================================
if __name__ == "__main__":
    df = pd.read_csv("data/processed/reports_with_entities.csv")
    print(f"Loaded {len(df)} reports with entities")

    relationships = build_relationships(df)

    os.makedirs("data/outputs", exist_ok=True)
    generate_network_html(relationships, "data/outputs/entity_network.html")

    # Save relationships CSV
    rel_df = pd.DataFrame(relationships)
    rel_df.to_csv("data/outputs/entity_relationships.csv", index=False)
    print(f"Saved: data/outputs/entity_relationships.csv")

    print("\n" + "=" * 60)
    print("RELATIONSHIP MAPPING COMPLETE!")
    print("Open data/outputs/entity_network.html in browser")
    print("=" * 60)