import React from 'react';

export default function RiskGauge({ score = 0, category = 'Low' }) {
    const radius = 60;
    const strokeWidth = 12;
    const cx = 100;
    const cy = 100;
    const circumference = Math.PI * radius;

    // NOTE: SVG presentation attributes need literal colours (canvas/SVG
    // rendering does not reliably resolve CSS custom properties here).
    const getScoreColor = (cat) => {
        switch(cat) {
            case 'Critical': return '#dc2626'; // red
            case 'High': return '#c2410c';     // orange
            case 'Medium': return '#b45309';   // amber
            case 'Low': return '#16a34a';      // green
            default: return '#64748b';         // slate
        }
    };

    const color = getScoreColor(category);
    const strokeDashoffset = circumference - (score / 100) * circumference;
    const needleAngle = (score / 100) * 180;

    return (
        <div className="flex flex-col items-center justify-center p-4">
            <svg width="200" height="120" viewBox="0 0 200 120" className="overflow-visible">
                {/* Background arc */}
                <path
                    d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
                    fill="none"
                    stroke="#cbd5e1"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                />
                
                {/* Foreground arc */}
                <path
                    d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    style={{ transition: 'stroke-dashoffset 1s ease-out' }}
                />

                {/* Needle */}
                <g style={{ transform: `rotate(${needleAngle}deg)`, transformOrigin: `${cx}px ${cy}px`, transition: 'transform 1s ease-out' }}>
                    <path d={`M ${cx - 4} ${cy} L ${cx} ${cy - radius + strokeWidth + 2} L ${cx + 4} ${cy} Z`} fill="#cbd5e1" />
                    <circle cx={cx} cy={cy} r="6" fill="#cbd5e1" />
                </g>

                {/* Score text */}
                <text x={cx} y={cy - 20} textAnchor="middle" fill="#0f172a" fontSize="24" fontWeight="bold">
                    {score}
                </text>
            </svg>
            <div className={`mt-2 px-4 py-1 rounded-full text-sm font-bold border ${
                category === 'Critical' ? 'bg-red-500/20 text-red-600 border-red-500/50' :
                category === 'High' ? 'bg-orange-500/20 text-orange-600 border-orange-500/50' :
                category === 'Medium' ? 'bg-yellow-500/20 text-yellow-600 border-yellow-500/50' :
                'bg-green-500/20 text-green-600 border-green-500/50'
            }`}>
                {category} Risk
            </div>
        </div>
    );
}
