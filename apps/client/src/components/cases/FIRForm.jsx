import React, { useEffect, useMemo, useState } from 'react';
import caseService from '../../services/caseService';
import { useAuth } from '../../context/AuthContext';
import {
    X, Loader2, ChevronRight, ChevronLeft, Plus, Trash2, AlertTriangle, HelpCircle
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { OSM_TILE_URL, OSM_ATTRIBUTION, OSM_MAX_ZOOM } from '../../config/mapTiles';
import PakistanCityLayer from '../maps/PakistanCityLayer';
import {
    PROVINCES, CITIES, COGNIZABLE_OFFENSES, citiesForProvince, findCity, PAKISTAN_CENTER
} from '../../config/pakistanLocations';
import {
    validatePKPhone, validateCNIC, validateIncidentDate, validateTimeOfDay, validateAddress, todayISO
} from '../../utils/validation';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix leaflet marker icon
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function LocationPicker({ position, onSelect }) {
    useMapEvents({ click: (e) => onSelect(e.latlng) });
    return position ? <Marker position={position} /> : null;
}

/** Fly the map to the selected city so the officer pins near the right place. */
function FlyToCity({ city }) {
    const map = useMap();
    useEffect(() => {
        if (city) map.flyTo([city.latitude, city.longitude], 11, { duration: 0.6 });
    }, [city, map]);
    return null;
}

const emptyAccused = () => ({
    name: '', cnic: '', address: '', physical_description: '', gender: 'Unknown', relationship: ''
});

const emptyWitness = () => ({ name: '', cnic: '', phone: '', address: '', statement: '' });

const FieldError = ({ message }) =>
    message ? (
        <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
            <AlertTriangle size={12} /> {message}
        </p>
    ) : null;

const Label = ({ children, required }) => (
    <label className="block text-sm text-gray-600 mb-1">
        {children} {required && <span className="text-red-500">*</span>}
    </label>
);

/**
 * FIR registration form.
 *
 * Collects everything a first-information report must carry — the nature of
 * the offence, the material facts, the incident date and time, the address
 * (province, city and street, checked against real Pakistani locations), the
 * accused, the witnesses, the applicant's CNIC and any supporting material —
 * and validates each step before it lets the officer continue.
 *
 * The same rules run on the server, so an error here is an error there too;
 * this form just never lets the officer reach the submit button with it.
 *
 * Pass `initialCase` (and `onSaved`) to edit an existing FIR.
 */
export default function FIRForm({ onClose, onSuccess, initialCase = null, onSaved = null }) {
    const editing = !!initialCase;
    const { user } = useAuth();
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});
    const [markerPos, setMarkerPos] = useState(
        initialCase?.incident_lat && initialCase?.incident_lng
            ? { lat: Number(initialCase.incident_lat), lng: Number(initialCase.incident_lng) }
            : null
    );
    const [files, setFiles] = useState([]);
    const [accusedUnknown, setAccusedUnknown] = useState(!!initialCase?.accused_unknown);

    const [form, setForm] = useState(() => ({
        title: initialCase?.title || '',
        crime_type: initialCase?.crime_type || COGNIZABLE_OFFENSES[4],
        is_cognizable: true,
        province: initialCase?.province || '',
        city: initialCase?.city || '',
        incident_date: initialCase?.incident_date ? String(initialCase.incident_date).slice(0, 10) : '',
        incident_time: initialCase?.incident_time ? String(initialCase.incident_time).slice(0, 5) : '',
        incident_location: initialCase?.incident_location || '',
        description: initialCase?.description || '',
        complainant_name: initialCase?.complainant_name || (user?.name && !editing ? user.name : ''),
        complainant_contact: initialCase?.complainant_contact || '',
        applicant_cnic: initialCase?.applicant_cnic || '',
        assigned_officer_id: initialCase?.assigned_officer_id || ''
    }));

    const [accused, setAccused] = useState(() => {
        if (!initialCase?.accused?.length) return [emptyAccused()];
        return initialCase.accused.map(a => ({
            name: a.name || '', cnic: a.cnic || '', address: a.address || '',
            physical_description: a.physical_description || '',
            gender: a.gender || 'Unknown', relationship: a.relationship || ''
        }));
    });

    const [witnesses, setWitnesses] = useState(() => {
        if (!initialCase?.witnesses?.length) return [];
        return initialCase.witnesses.map(w => ({
            name: w.name || '', cnic: w.cnic || '', phone: w.phone || '',
            address: w.address || '', statement: w.statement || ''
        }));
    });

    const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

    const cityOptions = useMemo(
        () => (form.province ? citiesForProvince(form.province) : []),
        [form.province]
    );

    const STEP_LABELS = [
        'Offence & Facts', 'Location', 'Persons Involved', 'Witnesses & Material', 'Applicant'
    ];

    // ── Per-step validation ────────────────────────────────────────────────

    const validateStep = () => {
        const errs = {};

        if (step === 1) {
            if (!form.title.trim()) errs.title = 'A case title is required';
            else if (form.title.trim().length < 5) errs.title = 'The title must be at least 5 characters';

            if (!form.crime_type) errs.crime_type = 'The nature of the offence is required';
            if (!form.is_cognizable) {
                errs.is_cognizable = 'An FIR may only be registered for a cognizable offence — confirm that this report concerns one';
            }

            const dateCheck = validateIncidentDate(form.incident_date);
            if (!dateCheck.ok) errs.incident_date = dateCheck.error;

            const timeCheck = validateTimeOfDay(form.incident_time);
            if (!timeCheck.ok) errs.incident_time = timeCheck.error;

            if (!form.description.trim()) errs.description = 'The material facts of the incident are required';
            else if (form.description.trim().length < 20) {
                errs.description = 'Describe the material facts in at least 20 characters — what happened and how';
            }
        }

        if (step === 2) {
            Object.assign(errs, validateAddress(form));
            if (!form.incident_location.trim()) {
                errs.incident_location = 'The incident location (street, area or landmark) is required';
            } else if (form.incident_location.trim().length < 5) {
                errs.incident_location = 'Describe the incident location in at least 5 characters';
            }
        }

        if (step === 3) {
            const hasAny = accused.some(a => a.name.trim() || a.physical_description.trim());
            if (!hasAny && !accusedUnknown) {
                errs.accused = 'List the accused — or confirm that the accused are not known and give a description where possible';
            }
            accused.forEach((a, i) => {
                const named = a.name.trim();
                const described = a.physical_description.trim();
                if (!named && !described) {
                    errs[`accused_${i}`] = 'Each entry needs a name or a physical description';
                    return;
                }
                if (a.cnic.trim()) {
                    const check = validateCNIC(a.cnic);
                    if (!check.ok) errs[`accused_${i}_cnic`] = check.error;
                }
            });
        }

        if (step === 4) {
            witnesses.forEach((w, i) => {
                if (!w.name.trim()) errs[`witness_${i}`] = 'A witness entry needs a name';
                if (w.phone.trim()) {
                    const check = validatePKPhone(w.phone);
                    if (!check.ok) errs[`witness_${i}_phone`] = check.error;
                }
                if (w.cnic.trim()) {
                    const check = validateCNIC(w.cnic);
                    if (!check.ok) errs[`witness_${i}_cnic`] = check.error;
                }
            });
        }

        if (step === 5) {
            if (!form.complainant_name.trim()) errs.complainant_name = 'The complainant name is required';
            else if (form.complainant_name.trim().length < 3) errs.complainant_name = 'Enter the full name of the complainant';

            const contactCheck = validatePKPhone(form.complainant_contact);
            if (!contactCheck.ok) errs.complainant_contact = contactCheck.error;

            const cnicCheck = validateCNIC(form.applicant_cnic);
            if (!cnicCheck.ok) errs.applicant_cnic = cnicCheck.error;
        }

        setFieldErrors(errs);
        const messages = Object.values(errs);
        return messages.length ? messages[0] : null;
    };

    const nextStep = () => {
        const err = validateStep();
        if (err) { setError(err); return; }
        setError('');
        setStep(s => s + 1);
    };

    const handleMapClick = (latlng) => {
        setMarkerPos(latlng);
        set('incident_lat', latlng.lat.toFixed(6));
        set('incident_lng', latlng.lng.toFixed(6));
    };

    // ── Accused / witness rows ─────────────────────────────────────────────

    const updateRow = (setter) => (index, key, value) =>
        setter(rows => rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));

    const addRow = (setter, blank) => setter(rows => [...rows, blank()]);
    const removeRow = (setter, index) => setter(rows => rows.filter((_, i) => i !== index));

    // ── Submit ─────────────────────────────────────────────────────────────

    const handleSubmit = async () => {
        const err = validateStep();
        if (err) { setError(err); return; }

        setLoading(true);
        setError('');
        try {
            const cityPoint = findCity(form.city);
            const fd = new FormData();
            const payload = {
                ...form,
                title: form.title.trim(),
                province: form.province,
                city: form.city,
                district: form.city, // the district a FIR is filed under is its city
                incident_location: form.incident_location.trim(),
                description: form.description.trim(),
                incident_time: form.incident_time || '',
                accused_unknown: accusedUnknown,
                accused: JSON.stringify(accused.filter(a => a.name.trim() || a.physical_description.trim())),
                witnesses: JSON.stringify(witnesses.filter(w => w.name.trim())),
                assigned_officer_id: form.assigned_officer_id || ''
            };
            // Default the coordinates to the selected city when no pin was set.
            if (!payload.incident_lat && cityPoint) {
                payload.incident_lat = cityPoint.latitude;
                payload.incident_lng = cityPoint.longitude;
            }
            Object.entries(payload).forEach(([k, v]) => fd.append(k, v === undefined || v === null ? '' : v));
            if (!editing) files.forEach(f => fd.append('supporting_material', f));

            const saved = editing
                ? await caseService.updateCase(initialCase.id, fd)
                : await caseService.submitFIR(fd);

            if (editing && onSaved) onSaved(saved);
            else onSuccess();
        } catch (e) {
            const data = e.response?.data;
            if (data?.details && typeof data.details === 'object') {
                setFieldErrors(data.details);
                setError(data.error || 'Check the highlighted fields');
            } else {
                setError(data?.error || e.message);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="flex justify-between items-center p-6 border-b border-slate-200">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">
                            {editing ? `Edit FIR ${initialCase.case_id}` : 'Register New FIR'}
                        </h2>
                        <p className="text-gray-600 text-sm mt-0.5">
                            Step {step} of 5 — {STEP_LABELS[step - 1]}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-gray-600 hover:text-slate-800" aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                {/* Step indicator */}
                <div className="px-6 pt-4 flex gap-2">
                    {STEP_LABELS.map((label, i) => (
                        <div key={i} className="flex-1">
                            <div className={`h-1.5 rounded-full ${i < step ? 'bg-indigo-500' : 'bg-slate-50'}`} />
                            <p className={`text-xs mt-1 ${i + 1 === step ? 'text-indigo-600 font-semibold' : 'text-gray-600'}`}>{label}</p>
                        </div>
                    ))}
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    {error && (
                        <div className="bg-red-500/10 border border-red-500/50 text-red-600 p-3 rounded text-sm">{error}</div>
                    )}

                    {/* ── Step 1 — Nature of the offence & material facts ── */}
                    {step === 1 && (
                        <>
                            <div>
                                <Label required>Case Title</Label>
                                <input value={form.title} onChange={e => set('title', e.target.value)}
                                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"
                                    placeholder="Brief descriptive title" />
                                <FieldError message={fieldErrors.title} />
                            </div>

                            <div>
                                <Label required>Nature of the Offence</Label>
                                <select value={form.crime_type} onChange={e => set('crime_type', e.target.value)}
                                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800">
                                    {COGNIZABLE_OFFENSES.map(t => <option key={t}>{t}</option>)}
                                </select>
                                <p className="text-xs text-gray-600 mt-1">
                                    Only cognizable offences can be registered as an FIR; the report remains subject to legal review.
                                </p>
                                <FieldError message={fieldErrors.crime_type} />
                            </div>

                            <label className="flex items-start gap-2 text-sm text-slate-700 bg-white border border-slate-200 rounded p-3">
                                <input type="checkbox" checked={form.is_cognizable}
                                    onChange={e => set('is_cognizable', e.target.checked)} className="mt-0.5" />
                                <span>I confirm this report concerns a cognizable offence.</span>
                            </label>
                            <FieldError message={fieldErrors.is_cognizable} />

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <Label required>Incident Date</Label>
                                    <input type="date" value={form.incident_date} max={todayISO()}
                                        onChange={e => set('incident_date', e.target.value)}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                                    <FieldError message={fieldErrors.incident_date} />
                                </div>
                                <div>
                                    <Label>Incident Time <span className="text-xs text-gray-600">(if known)</span></Label>
                                    <input type="time" value={form.incident_time}
                                        onChange={e => set('incident_time', e.target.value)}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                                    <FieldError message={fieldErrors.incident_time} />
                                </div>
                            </div>

                            <div>
                                <Label required>Material Facts</Label>
                                <textarea rows={5} value={form.description} onChange={e => set('description', e.target.value)}
                                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"
                                    placeholder="What happened — the incident, the nature of the act, and how it unfolded..." />
                                <FieldError message={fieldErrors.description} />
                            </div>
                        </>
                    )}

                    {/* ── Step 2 — Location ── */}
                    {step === 2 && (
                        <>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <Label required>Province</Label>
                                    <select value={form.province}
                                        onChange={e => {
                                            set('province', e.target.value);
                                            set('city', '');
                                        }}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800">
                                        <option value="">Select province…</option>
                                        {PROVINCES.map(p => <option key={p}>{p}</option>)}
                                    </select>
                                    <FieldError message={fieldErrors.province} />
                                </div>
                                <div>
                                    <Label required>City</Label>
                                    <select value={form.city} onChange={e => set('city', e.target.value)}
                                        disabled={!form.province}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 disabled:bg-slate-50">
                                        <option value="">{
                                            form.province ? 'Select city…' : 'Select a province first'
                                        }</option>
                                        {cityOptions.map(c => <option key={c}>{c}</option>)}
                                    </select>
                                    <FieldError message={fieldErrors.city} />
                                </div>
                            </div>

                            <div>
                                <Label required>Incident Location</Label>
                                <input value={form.incident_location} onChange={e => set('incident_location', e.target.value)}
                                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"
                                    placeholder="Street address, area or landmark" />
                                <FieldError message={fieldErrors.incident_location} />
                            </div>

                            <div>
                                <Label>Pin Location on Map <span className="text-gray-600 text-xs">(click to set)</span></Label>
                                <div className="rounded-lg overflow-hidden border border-slate-300" style={{ height: 250 }}>
                                    <MapContainer
                                        center={markerPos
                                            ? [markerPos.lat, markerPos.lng]
                                            : [PAKISTAN_CENTER.latitude, PAKISTAN_CENTER.longitude]}
                                        zoom={5} style={{ height: '100%', width: '100%' }}>
                                        <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} maxZoom={OSM_MAX_ZOOM} />
                                        {/* English city names on their real coordinates. */}
                                        <PakistanCityLayer zoomOnlyBelow={9} />
                                        <FlyToCity city={form.city && !markerPos ? findCity(form.city) : null} />
                                        <LocationPicker position={markerPos} onSelect={handleMapClick} />
                                    </MapContainer>
                                </div>
                                {markerPos && (
                                    <p className="text-xs text-green-600 mt-1">
                                        Latitude: {markerPos.lat.toFixed(6)}, Longitude: {markerPos.lng.toFixed(6)}
                                    </p>
                                )}
                            </div>
                        </>
                    )}

                    {/* ── Step 3 — Persons involved ── */}
                    {step === 3 && (
                        <>
                            <p className="text-sm text-gray-600">
                                Record the accused — names and addresses where known, or a physical description where the
                                accused could not be identified. Nothing here has to be invented.
                            </p>
                            <label className="flex items-center gap-2 text-sm text-slate-700 bg-white border border-slate-200 rounded p-3">
                                <input type="checkbox" checked={accusedUnknown}
                                    onChange={e => setAccusedUnknown(e.target.checked)} />
                                <span>The accused are not known / could not be identified at the time of reporting</span>
                            </label>
                            <FieldError message={fieldErrors.accused} />

                            {!accusedUnknown && accused.map((a, i) => (
                                <div key={i} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-semibold text-slate-700">Accused {i + 1}</p>
                                        {accused.length > 1 && (
                                            <button onClick={() => removeRow(setAccused, i)}
                                                className="text-red-500 hover:text-red-700" aria-label="Remove accused">
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <Label>Name</Label>
                                            <input value={a.name} onChange={e => updateRow(setAccused)(i, 'name', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm"
                                                placeholder="If known" />
                                        </div>
                                        <div>
                                            <Label>CNIC</Label>
                                            <input value={a.cnic} onChange={e => updateRow(setAccused)(i, 'cnic', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm"
                                                placeholder="XXXXX-XXXXXXX-X" />
                                            <FieldError message={fieldErrors[`accused_${i}_cnic`]} />
                                        </div>
                                    </div>
                                    <div>
                                        <Label>Address <span className="text-xs text-gray-600">(if known)</span></Label>
                                        <input value={a.address} onChange={e => updateRow(setAccused)(i, 'address', e.target.value)}
                                            className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm" />
                                    </div>
                                    <div>
                                        <Label>Physical Description <span className="text-xs text-gray-600">(required when the name is unknown)</span></Label>
                                        <textarea rows={2} value={a.physical_description}
                                            onChange={e => updateRow(setAccused)(i, 'physical_description', e.target.value)}
                                            className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm"
                                            placeholder="Height, build, complexion, clothing, distinguishing marks…" />
                                        <FieldError message={fieldErrors[`accused_${i}`]} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <Label>Gender</Label>
                                            <select value={a.gender} onChange={e => updateRow(setAccused)(i, 'gender', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm">
                                                {['Unknown', 'Male', 'Female', 'Other'].map(g => <option key={g}>{g}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <Label>Relationship to Complainant</Label>
                                            <input value={a.relationship}
                                                onChange={e => updateRow(setAccused)(i, 'relationship', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm"
                                                placeholder="e.g. stranger, neighbour" />
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {!accusedUnknown && (
                                <button onClick={() => addRow(setAccused, emptyAccused)}
                                    className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800 text-sm font-medium">
                                    <Plus size={15} /> Add another accused
                                </button>
                            )}
                        </>
                    )}

                    {/* ── Step 4 — Witnesses & supporting material ── */}
                    {step === 4 && (
                        <>
                            <p className="text-sm text-gray-600">
                                Witnesses are recorded when available — a report is valid without them.
                            </p>

                            {witnesses.map((w, i) => (
                                <div key={i} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-semibold text-slate-700">Witness {i + 1}</p>
                                        <button onClick={() => removeRow(setWitnesses, i)}
                                            className="text-red-500 hover:text-red-700" aria-label="Remove witness">
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <Label required>Name</Label>
                                            <input value={w.name} onChange={e => updateRow(setWitnesses)(i, 'name', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm" />
                                            <FieldError message={fieldErrors[`witness_${i}`]} />
                                        </div>
                                        <div>
                                            <Label>Contact Number</Label>
                                            <input value={w.phone} onChange={e => updateRow(setWitnesses)(i, 'phone', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm"
                                                placeholder="03XX-XXXXXXX" />
                                            <FieldError message={fieldErrors[`witness_${i}_phone`]} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <Label>CNIC</Label>
                                            <input value={w.cnic} onChange={e => updateRow(setWitnesses)(i, 'cnic', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm"
                                                placeholder="XXXXX-XXXXXXX-X" />
                                            <FieldError message={fieldErrors[`witness_${i}_cnic`]} />
                                        </div>
                                        <div>
                                            <Label>Address</Label>
                                            <input value={w.address} onChange={e => updateRow(setWitnesses)(i, 'address', e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm" />
                                        </div>
                                    </div>
                                    <div>
                                        <Label>Statement <span className="text-xs text-gray-600">(if available)</span></Label>
                                        <textarea rows={2} value={w.statement}
                                            onChange={e => updateRow(setWitnesses)(i, 'statement', e.target.value)}
                                            className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 text-sm" />
                                    </div>
                                </div>
                            ))}

                            <button onClick={() => addRow(setWitnesses, emptyWitness)}
                                className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800 text-sm font-medium">
                                <Plus size={15} /> Add witness
                            </button>

                            <div className="bg-white border border-slate-200 rounded-lg p-4">
                                <p className="text-sm font-semibold text-slate-700 mb-1">Supporting Material</p>
                                <p className="text-xs text-gray-600 mb-3 flex items-start gap-1">
                                    <HelpCircle size={13} className="mt-0.5 shrink-0" />
                                    Documents, photographs, medical reports and electronic/CCTV records, if available.
                                    Each file is sealed with a SHA-256 hash and enters the evidence vault.
                                </p>
                                <input type="file" multiple
                                    onChange={e => setFiles(Array.from(e.target.files || []))}
                                    className="block w-full text-sm text-gray-600" />
                                {files.length > 0 && (
                                    <ul className="mt-2 text-xs text-slate-600 list-disc list-inside">
                                        {files.map(f => <li key={f.name}>{f.name} ({(f.size / 1024).toFixed(0)} KB)</li>)}
                                    </ul>
                                )}
                            </div>
                        </>
                    )}

                    {/* ── Step 5 — Applicant & review ── */}
                    {step === 5 && (
                        <>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <Label required>Complainant Name</Label>
                                    <input value={form.complainant_name} onChange={e => set('complainant_name', e.target.value)}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                                    <FieldError message={fieldErrors.complainant_name} />
                                </div>
                                <div>
                                    <Label required>Contact Number</Label>
                                    <input value={form.complainant_contact} onChange={e => set('complainant_contact', e.target.value)}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"
                                        placeholder="03XX-XXXXXXX or +92-3XX-XXXXXXX" />
                                    <FieldError message={fieldErrors.complainant_contact} />
                                </div>
                            </div>

                            <div>
                                <Label required>Applicant CNIC</Label>
                                <input value={form.applicant_cnic} onChange={e => set('applicant_cnic', e.target.value)}
                                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"
                                    placeholder="XXXXX-XXXXXXX-X" />
                                <FieldError message={fieldErrors.applicant_cnic} />
                            </div>

                            {!editing && (
                                <div>
                                    <Label>Assign Lead Officer (optional)</Label>
                                    <input type="number" placeholder="Officer User ID" value={form.assigned_officer_id}
                                        onChange={e => set('assigned_officer_id', e.target.value)}
                                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                                    <p className="text-xs text-gray-600 mt-1">
                                        Additional officers can be assigned after registration.
                                    </p>
                                </div>
                            )}

                            <div className="bg-white rounded-lg p-4 border border-slate-200 space-y-2 text-sm">
                                <p className="text-gray-600 font-semibold mb-2">Review</p>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div><span className="text-gray-600">Title:</span> <span className="text-slate-800">{form.title}</span></div>
                                    <div><span className="text-gray-600">Offence:</span> <span className="text-slate-800">{form.crime_type}</span></div>
                                    <div><span className="text-gray-600">Province:</span> <span className="text-slate-800">{form.province}</span></div>
                                    <div><span className="text-gray-600">City:</span> <span className="text-slate-800">{form.city}</span></div>
                                    <div><span className="text-gray-600">Date:</span> <span className="text-slate-800">{form.incident_date}</span></div>
                                    <div><span className="text-gray-600">Time:</span> <span className="text-slate-800">{form.incident_time || '—'}</span></div>
                                    <div><span className="text-gray-600">Complainant:</span> <span className="text-slate-800">{form.complainant_name}</span></div>
                                    <div><span className="text-gray-600">CNIC:</span> <span className="text-slate-800">{form.applicant_cnic}</span></div>
                                    <div><span className="text-gray-600">Accused:</span> <span className="text-slate-800">{accusedUnknown ? 'Not known' : `${accused.filter(a => a.name.trim() || a.physical_description.trim()).length} listed`}</span></div>
                                    <div><span className="text-gray-600">Witnesses:</span> <span className="text-slate-800">{witnesses.filter(w => w.name.trim()).length}</span></div>
                                    {!editing && (
                                        <div><span className="text-gray-600">Material:</span> <span className="text-slate-800">{files.length} file(s)</span></div>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-slate-200 flex justify-between">
                    <button onClick={step === 1 ? onClose : () => { setError(''); setStep(s => s - 1); }}
                        className="flex items-center gap-2 text-gray-600 hover:text-slate-800 px-4 py-2 rounded transition-colors">
                        <ChevronLeft size={16} /> {step === 1 ? 'Cancel' : 'Back'}
                    </button>
                    {step < 5 ? (
                        <button onClick={nextStep}
                            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                            Next <ChevronRight size={16} />
                        </button>
                    ) : (
                        <button onClick={handleSubmit} disabled={loading}
                            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                            {loading ? <Loader2 size={16} className="animate-spin" /> : null}
                            {editing ? 'Save Changes' : 'Register FIR'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
