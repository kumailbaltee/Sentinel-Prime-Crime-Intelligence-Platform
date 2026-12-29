import networkx as nx
from pyvis.network import Network
import json
import os

def generate_network_map(data_path, output_path):
    if not os.path.exists(data_path):
        print(f"Data not found at {data_path}")
        return

    with open(data_path, 'r') as f:
        data = json.load(f)

    G = nx.Graph()
    
    for offender in data:
        oid = offender['offender_id']
        name = offender['name']
        risk = offender['risk_score_historical']
        
        # Color based on risk
        color = "#2ecc71" # Low
        if risk > 0.7:
            color = "#e74c3c" # High
        elif risk > 0.4:
            color = "#f39c12" # Medium
            
        G.add_node(oid, label=name, title=f"Risk: {risk}", color=color, size=20 + (risk * 20))
        
        for assoc in offender.get('associations', []):
            G.add_edge(oid, assoc)

    net = Network(height="750px", width="100%", bgcolor="#222222", font_color="white", notebook=False)
    net.from_nx(G)
    net.toggle_physics(True)
    
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    net.save_graph(output_path)
    print(f"Network map generated at {output_path}")

if __name__ == "__main__":
    from config import CONFIG
    generate_network_map(CONFIG["RAW_DATA"], os.path.join(CONFIG["OUTPUTS_DIR"], "criminal_network.html"))
