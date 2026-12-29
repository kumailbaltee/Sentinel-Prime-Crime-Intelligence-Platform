import React, { useEffect, useState, useRef } from 'react';
import { Network } from 'vis-network/standalone/esm/vis-network.js';
import profilerService from '../../services/profilerService';
import { Loader2 } from 'lucide-react';

export default function NetworkGraph({ offenderId }) {
    const container = useRef(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const data = await profilerService.getNetwork(offenderId);
                
                // NOTE: vis-network paints to a <canvas>; it cannot resolve CSS
                // custom properties, so literal hex values are required here.
                const getCatColor = (cat) => {
                    switch(cat) {
                        case 'Critical': return '#dc2626';
                        case 'High': return '#c2410c';
                        case 'Medium': return '#b45309';
                        case 'Low': return '#16a34a';
                        default: return '#64748b';
                    }
                };

                const nodes = data.nodes.map(n => ({
                    id: n.id,
                    label: n.label,
                    color: {
                        background: n.is_center ? '#2563eb' : '#ffffff',
                        border: n.is_center ? '#2563eb' : getCatColor(n.risk_category)
                    },
                    borderWidth: n.is_center ? 3 : 2,
                    font: { color: '#0f172a', face: 'system-ui' },
                    shape: 'dot',
                    size: n.is_center ? 30 : 20
                }));

                const edges = data.edges.map(e => ({
                    from: e.from,
                    to: e.to,
                    label: e.label,
                    font: { color: '#64748b', size: 10, face: 'system-ui' },
                    color: { color: '#94a3b8' },
                    arrows: 'to'
                }));

                const netData = { nodes, edges };
                const options = {
                    physics: {
                        barnesHut: {
                            gravitationalConstant: -2000,
                            centralGravity: 0.3,
                            springLength: 150
                        }
                    }
                };

                new Network(container.current, netData, options);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [offenderId]);

    return (
        <div className="w-full h-[500px] bg-slate-100 rounded-xl border border-slate-200 relative">
            {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-100/50 z-10">
                    <Loader2 size={32} className="animate-spin text-indigo-600" />
                </div>
            )}
            <div ref={container} className="w-full h-full" />
        </div>
    );
}
