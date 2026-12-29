import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OSM_TILE_URL, OSM_TILE_OPTIONS } from '../../config/mapTiles';
import { PAKISTAN_CENTER } from '../../config/pakistanLocations';

/**
 * A plain Leaflet map for the command screens.
 *
 * Follows `components/forecast/CrimeHeatmap.jsx`: raw Leaflet rather than
 * react-leaflet, the shared English tile layer, and the same popup escaping.
 * A point is drawn only when it carries real coordinates — the map never
 * falls back to a guessed position for an alert that has no fix.
 */

const esc = (value) => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export default function SpMap({ points = [], height = 340, emptyLabel = 'No positions to plot for the current selection.' }) {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);

    useEffect(() => {
        if (!containerRef.current || mapRef.current) return undefined;

        mapRef.current = L.map(containerRef.current, {
            center: [PAKISTAN_CENTER.latitude, PAKISTAN_CENTER.longitude],
            zoom: 6,
            zoomControl: true,
            scrollWheelZoom: false
        });
        L.tileLayer(OSM_TILE_URL, OSM_TILE_OPTIONS).addTo(mapRef.current);
        layerRef.current = L.layerGroup().addTo(mapRef.current);

        return () => {
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
                layerRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!layerRef.current || !mapRef.current) return;
        layerRef.current.clearLayers();

        const plotted = [];
        points.forEach((point) => {
            const lat = Number(point.lat);
            const lng = Number(point.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
            if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

            const color = point.color || '#dc2626';
            const marker = L.circleMarker([lat, lng], {
                radius: point.radius || 9,
                color,
                fillColor: color,
                fillOpacity: 0.6,
                weight: 2
            });

            const lines = [
                point.title ? `<strong style="font-size:13px;">${esc(point.title)}</strong>` : '',
                point.line1 ? `<div>${esc(point.line1)}</div>` : '',
                point.line2 ? `<div>${esc(point.line2)}</div>` : '',
                point.line3 ? `<div>${esc(point.line3)}</div>` : ''
            ].filter(Boolean).join('');

            marker.bindPopup(`<div style="min-width:150px;font-family:sans-serif;">${lines}</div>`);
            layerRef.current.addLayer(marker);
            plotted.push([lat, lng]);
        });

        if (plotted.length === 1) {
            mapRef.current.setView(plotted[0], 12);
        } else if (plotted.length > 1) {
            mapRef.current.fitBounds(plotted, { padding: [30, 30], maxZoom: 12 });
        } else {
            mapRef.current.setView([PAKISTAN_CENTER.latitude, PAKISTAN_CENTER.longitude], 6);
        }
    }, [points]);

    const plotable = points.filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)));

    return (
        <div style={{ position: 'relative', height }}>
            <div ref={containerRef} style={{ height: '100%', width: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
            {plotable.length === 0 && (
                <div
                    style={{
                        position: 'absolute', inset: 0, display: 'flex',
                        alignItems: 'center', justifyContent: 'center',
                        background: 'var(--bg-elevated)', borderRadius: 8,
                        border: '1px dashed var(--border)',
                        fontSize: 12, color: 'var(--text-muted)', textAlign: 'center',
                        padding: 16, pointerEvents: 'none'
                    }}
                >
                    {emptyLabel}
                </div>
            )}
        </div>
    );
}
