import pandas as pd
import networkx as nx
from pyvis.network import Network
import os

def create_entity_map(input_path, output_path):
    print(f"🕸️ Generating Relationship Mapping from {input_path}...")
    
    if not os.path.exists(input_path):
        print(f"❌ Error: {input_path} not found.")
        return

    df = pd.read_csv(input_path)
    G = nx.Graph()

    # Process each row to build connections
    for _, row in df.iterrows():
        persons = str(row.get('extracted_persons', '')).split(', ')
        orgs = str(row.get('extracted_orgs', '')).split(', ')
        locs = str(row.get('extracted_locations', '')).split(', ')

        # Clean empty strings
        persons = [p for p in persons if p and p != 'nan']
        orgs = [o for o in orgs if o and o != 'nan']
        locs = [l for l in locs if l and l != 'nan']

        # Add nodes and edges
        for p in persons:
            G.add_node(p, label=p, title=f"Person: {p}", color='#f26207')
            for o in orgs:
                G.add_node(o, label=o, title=f"Organization: {o}", color='#FF3131')
                G.add_edge(p, o, weight=1)
            for l in locs:
                G.add_node(l, label=l, title=f"Location: {l}", color='#10b981')
                G.add_edge(p, l, weight=1)
        
        for o in orgs:
            for l in locs:
                G.add_edge(o, l, weight=1)

    # Create PyVis Network
    net = Network(height="750px", width="100%", bgcolor="#0a0a0a", font_color="white", notebook=False)
    net.from_nx(G)
    
    # Custom physics for better layout
    net.set_options("""
    var options = {
      "nodes": {
        "borderWidth": 2,
        "size": 25
      },
      "edges": {
        "color": {
          "inherit": true
        },
        "smooth": false
      },
      "physics": {
        "forceAtlas2Based": {
          "gravitationalConstant": -50,
          "centralGravity": 0.01,
          "springLength": 100,
          "springConstant": 0.08
        },
        "maxVelocity": 50,
        "solver": "forceAtlas2Based",
        "timestep": 0.35,
        "stabilization": { "iterations": 150 }
      }
    }
    """)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    net.save_graph(output_path)
    print(f"✅ Interactive entity map saved to {output_path}")

if __name__ == "__main__":
    create_entity_map(
        "data/processed/reports_with_entities.csv",
        "data/outputs/entity_network.html"
    )
