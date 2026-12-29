def build_network(offender_id, associations):
    nodes_dict = {}
    edges = []
    
    # Center node (we rely on the associations list to optionally provide names/categories,
    # but normally the center node ID is enough, the caller will format it)
    
    nodes_dict[offender_id] = {
        'id': offender_id,
        'label': 'Target Offender',
        'is_center': True
    }
    
    for assoc in associations:
        id1 = assoc.get('offender_id_1')
        id2 = assoc.get('offender_id_2')
        rel = assoc.get('association_type', 'associate')
        name1 = assoc.get('name1', f'ID:{id1}')
        name2 = assoc.get('name2', f'ID:{id2}')
        cat1 = assoc.get('risk_category1', 'Unknown')
        cat2 = assoc.get('risk_category2', 'Unknown')
        
        if id1 not in nodes_dict:
            nodes_dict[id1] = {'id': id1, 'label': name1, 'risk_category': cat1, 'is_center': id1 == offender_id}
        else:
            if nodes_dict[id1]['label'] == 'Target Offender' and name1 and not name1.startswith('ID:'):
                nodes_dict[id1]['label'] = name1
                nodes_dict[id1]['risk_category'] = cat1
                
        if id2 not in nodes_dict:
            nodes_dict[id2] = {'id': id2, 'label': name2, 'risk_category': cat2, 'is_center': id2 == offender_id}
        else:
            if nodes_dict[id2]['label'] == 'Target Offender' and name2 and not name2.startswith('ID:'):
                nodes_dict[id2]['label'] = name2
                nodes_dict[id2]['risk_category'] = cat2
                
        edges.append({
            'from': id1,
            'to': id2,
            'label': rel
        })
        
    return {
        'nodes': list(nodes_dict.values()),
        'edges': edges
    }