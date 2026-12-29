import React, { useState } from 'react';
import operationsService from '../../services/operationsService';
import { Navigation, Loader2, CheckCircle2, AlertTriangle, MapPin, Cpu, Keyboard } from 'lucide-react';

/**
 * Module 8 — Officer position reporting.
 *
 * Sends the signed-in officer's coordinates to the command centre. Two
 * clearly separated inputs exist:
 *
 *   • DEVICE GPS   — read from the browser's geolocation sensor and sent with
 *                   `source: 'device'`; this is the only path that stores a
 *                   position as real GPS data.
 *   • MANUAL / DEMO — typed by hand or picked from the demonstration cities;
 *                   sent with `source: 'manual'` or `source: 'simulated'` and
 *                   stored flagged as simulated, so it can never be shown as
 *                   real telemetry.
 */
export default function LocationTransmitter({ missionId }) {
    const [lat, setLat] = useState('');
    const [lng, setLng] = useState('');
    // How the current coordinates were obtained: 'device' | 'manual' | 'simulated'.
    const [source, setSource] = useState('manual');
    const [status, setStatus] = useState('on_task');
    const [battery, setBattery] = useState('');
    const [locating, setLocating] = useState(false);
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState(null);

    const useBrowserLocation = () => {
        if (!navigator.geolocation) {
            setResult({ type: 'error', text: 'This browser does not expose a location API — enter the coordinates manually.' });
            return;
        }
        setLocating(true);
        setResult(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setLat(pos.coords.latitude.toFixed(6));
                setLng(pos.coords.longitude.toFixed(6));
                setSource('device');
                if (pos.coords.accuracy != null) {
                    setResult({ type: 'info', text: `Device located to within ${Math.round(pos.coords.accuracy)} m.` });
                }
                setLocating(false);
            },
            (err) => {
                setResult({ type: 'error', text: `Could not read the device location: ${err.message}. Enter the coordinates manually (they will be flagged as simulated).` });
                setSource('manual');
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const transmit = async (e) => {
        e.preventDefault();
        const la = parseFloat(lat);
        const ln = parseFloat(lng);
        if (Number.isNaN(la) || Number.isNaN(ln)) {
            setResult({ type: 'error', text: 'Enter a valid latitude and longitude.' });
            return;
        }
        setSending(true);
        setResult(null);
        try {
            await operationsService.recordLocation({
                mission_id: missionId || null,
                latitude: la,
                longitude: ln,
                status,
                battery_level: battery === '' ? null : parseInt(battery, 10),
                // The provenance travels with the position; the server flags
                // anything that is not device GPS as simulated.
                source
            });
            setResult({
                type: 'success',
                text: source === 'device'
                    ? 'Position transmitted from the device sensor.'
                    : 'Position transmitted — recorded as SIMULATED (not device GPS).'
            });
        } catch (err) {
            setResult({ type: 'error', text: err.response?.data?.error || 'Could not transmit the position.' });
        } finally {
            setSending(false);
        }
    };

    const isDevice = source === 'device';

    return (
        <div className="sp-card" style={{ padding: 16 }}>
            <div className="flex items-center gap-2 mb-1">
                <Navigation size={14} style={{ color: 'var(--accent)' }} />
                <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Transmit My Position
                </h3>
            </div>
            {/* The source badge is always visible: command must be able to tell
                device GPS from demonstration input at a glance. */}
            <div className="flex items-center gap-2 mb-3">
                {isDevice ? (
                    <span className="badge-low" style={{ fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Cpu size={10} /> DEVICE GPS
                    </span>
                ) : (
                    <span className="badge-medium" style={{ fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Keyboard size={10} /> {source === 'simulated' ? 'SIMULATED POSITION' : 'MANUAL INPUT — STORED AS SIMULATED'}
                    </span>
                )}
            </div>

            {result && (
                <div className={`alert-${result.type === 'success' ? 'success' : result.type === 'info' ? 'info' : 'error'} mb-3`}
                     style={{ padding: '8px 10px', fontSize: 12 }}>
                    {result.type === 'success' ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                    <span>{result.text}</span>
                </div>
            )}

            <form onSubmit={transmit}>
                <div className="grid grid-cols-2 gap-2 mb-2">
                    <div>
                        <label className="sp-label">Latitude</label>
                        <input className="sp-input" value={lat}
                            onChange={e => { setLat(e.target.value); setSource('manual'); }}
                            placeholder="33.684400" inputMode="decimal" style={{ fontSize: 12 }} />
                    </div>
                    <div>
                        <label className="sp-label">Longitude</label>
                        <input className="sp-input" value={lng}
                            onChange={e => { setLng(e.target.value); setSource('manual'); }}
                            placeholder="73.047900" inputMode="decimal" style={{ fontSize: 12 }} />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-3">
                    <div>
                        <label className="sp-label">Status</label>
                        <select className="sp-input" value={status} onChange={e => setStatus(e.target.value)} style={{ fontSize: 12 }}>
                            <option value="on_task">On task</option>
                            <option value="en_route">En route</option>
                            <option value="available">Available</option>
                            <option value="off_duty">Off duty</option>
                            <option value="emergency">Emergency</option>
                        </select>
                    </div>
                    <div>
                        <label className="sp-label">Battery %</label>
                        <input className="sp-input" type="number" min="0" max="100" value={battery}
                            onChange={e => setBattery(e.target.value)} placeholder="—" style={{ fontSize: 12 }} />
                    </div>
                </div>

                <div className="flex gap-2">
                    <button type="button" onClick={useBrowserLocation} className="sp-btn-ghost" style={{ flex: 1, padding: '7px 12px' }} disabled={locating}>
                        {locating ? <Loader2 size={13} className="animate-spin" /> : <MapPin size={13} />} Use device GPS
                    </button>
                    <button type="submit" className="sp-btn-primary" style={{ flex: 1, padding: '7px 12px' }} disabled={sending}>
                        {sending ? <Loader2 size={13} className="animate-spin" /> : <Navigation size={13} />} Transmit
                    </button>
                </div>
                {!isDevice && (
                    <p style={{ fontSize: 10, color: 'var(--warning)', marginTop: 8 }}>
                        Hand-entered or demonstration positions are stored and displayed as SIMULATED — never as real GPS telemetry.
                    </p>
                )}
            </form>
        </div>
    );
}
