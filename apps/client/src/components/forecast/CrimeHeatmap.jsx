import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import forecastService from '../../services/forecastService';
import { OSM_TILE_URL, OSM_TILE_OPTIONS } from '../../config/mapTiles';
import { CITIES, PAKISTAN_CENTER } from '../../config/pakistanLocations';
import { RefreshCw, Loader2 } from 'lucide-react';

// NOTE: Leaflet renders markers to <canvas>/<svg>; CSS custom properties are
// not resolved there, so literal hex values are required.
const getRiskColor = (score) => {
    if (score >= 0.75) return '#dc2626';  // red    — Critical
    if (score >= 0.50) return '#c2410c';  // orange — High
    if (score >= 0.25) return '#b45309';  // amber  — Medium
    return '#16a34a';                     // green  — Low
};

/** Escape interpolated text before it goes into popup HTML. */
const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * English city labels over the raw Leaflet map.
 *
 * The tile layer may spell a city in the local script; these markers put the
 * English name on the real coordinates, so a reader of this platform always
 * sees "Lahore", "Karachi", "Peshawar".
 */
const addCityLabels = (map) => {
    const layer = L.featureGroup();
    CITIES.forEach((city) => {
        const m = L.circleMarker([city.latitude, city.longitude], {
            radius: 3,
            color: '#1e40af',
            fillColor: '#3b82f6',
            fillOpacity: 0.9,
            weight: 1
        });
        m.bindTooltip(
            `<span style="font-family:sans-serif;font-size:10px;font-weight:600;color:#1f2937;">${esc(city.name)}</span>`,
            { permanent: true, direction: 'top', offset: [0, -6], className: 'sp-city-label' }
        );
        layer.addLayer(m);
    });
    layer.addTo(map);

    // Hide the city labels once the map is zoomed to street level — the
    // basemap's own labels take over there and the dots become noise.
    const apply = () => {
        const el = layer.getContainer?.();
        if (el) el.style.display = map.getZoom() > 8 ? 'none' : '';
    };
    map.on('zoomend', apply);
    apply();
    return layer;
};

export default function CrimeHeatmap() {
    const mapRef       = useRef(null);   // DOM container ref
    const leafletRef   = useRef(null);   // Leaflet map instance
    const markersLayer = useRef(null);   // LayerGroup for circle markers

    const [loading, setLoading] = useState(true);
    const [error,   setError]   = useState('');

    // ── initialise map exactly once ──────────────────────────────────────────
    useEffect(() => {
        if (!mapRef.current || leafletRef.current) return;

        leafletRef.current = L.map(mapRef.current, {
            center:    [PAKISTAN_CENTER.latitude, PAKISTAN_CENTER.longitude],
            zoom:      6,
            zoomControl: true,
        });

        L.tileLayer(OSM_TILE_URL, OSM_TILE_OPTIONS).addTo(leafletRef.current);

        // English names for the Pakistani cities, on their real coordinates.
        addCityLabels(leafletRef.current);

        markersLayer.current = L.layerGroup().addTo(leafletRef.current);

        // ── cleanup on unmount ────────────────────────────────────────────────
        return () => {
            if (leafletRef.current) {
                leafletRef.current.remove();
                leafletRef.current   = null;
                markersLayer.current = null;
            }
        };
    }, []);

    // ── draw markers whenever hotspots data changes ──────────────────────────
    const drawMarkers = useCallback((hotspots) => {
        if (!markersLayer.current) return;
        markersLayer.current.clearLayers();

        hotspots.forEach((hs) => {
            const color  = getRiskColor(hs.risk_score);
            const radius = Math.max(12, hs.risk_score * 40);

            const circle = L.circleMarker([hs.latitude, hs.longitude], {
                radius,
                color,
                fillColor:   color,
                fillOpacity: 0.55,
                weight:      2,
            });

            circle.bindPopup(`
                <div style="min-width:160px;font-family:sans-serif;">
                    <strong style="font-size:14px;">${esc(hs.district)}</strong><br/>
                    Risk Score: <strong>${esc((hs.risk_score * 100).toFixed(1))}%</strong><br/>
                    <span style="color:#4338ca;font-weight:600;">${esc(hs.dominant_crime_type)}</span>
                </div>
            `);

            markersLayer.current.addLayer(circle);
        });
    }, []);

    // ── fetch hotspots from API ──────────────────────────────────────────────
    const fetchHotspots = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const data = await forecastService.getHotspots();
            drawMarkers(data);
        } catch (err) {
            console.error('Failed to load hotspots', err);
            // Report what actually went wrong rather than blaming the model
            // service for an authorisation or session problem.
            const status = err.response?.status;
            if (status === 401) {
                setError('Your session has expired. Sign in again to load the threat data.');
            } else if (status === 403) {
                setError('Your role does not have access to the forecast module.');
            } else {
                setError(err.response?.data?.error
                    || 'Could not load the threat data. The API or the AI service may be unavailable.');
            }
        } finally {
            setLoading(false);
        }
    }, [drawMarkers]);

    // ── load on mount ────────────────────────────────────────────────────────
    useEffect(() => {
        fetchHotspots();
    }, [fetchHotspots]);

    return (
        <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200 flex flex-col" style={{ height: '500px' }}>
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-slate-800">Live Threat Heatmap</h2>
                <button
                    onClick={fetchHotspots}
                    disabled={loading}
                    className="flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-700 disabled:opacity-50 transition-colors"
                >
                    {loading
                        ? <Loader2 size={16} className="animate-spin" />
                        : <RefreshCw size={16} />}
                    Refresh
                </button>
            </div>

            {error && (
                <div className="text-red-600 text-sm mb-2 bg-red-50/20 border border-red-200 rounded px-3 py-2">
                    {error}
                </div>
            )}

            {/* Legend */}
            <div className="flex items-center gap-4 mb-3 text-xs text-gray-600">
                {[
                    { color: '#16a34a', label: 'Low' },
                    { color: '#b45309', label: 'Medium' },
                    { color: '#c2410c', label: 'High' },
                    { color: '#dc2626', label: 'Critical' },
                ].map(({ color, label }) => (
                    <span key={label} className="flex items-center gap-1">
                        <span style={{ background: color, borderRadius: '50%', width: 10, height: 10, display: 'inline-block' }} />
                        {label}
                    </span>
                ))}
            </div>

            {/* Leaflet map container */}
            <div
                ref={mapRef}
                className="flex-1 rounded-lg border border-slate-200"
                style={{ minHeight: 0 }}
            />
        </div>
    );
}
