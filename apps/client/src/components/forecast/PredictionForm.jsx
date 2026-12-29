import React, { useState } from 'react';
import forecastService from '../../services/forecastService';
import { Loader2 } from 'lucide-react';
import { DISTRICT_NAMES } from '../../config/pakistanLocations';

// English city names shared with the rest of the platform — the same list
// drives the map markers, the FIR form and the mission districts.
const districts = DISTRICT_NAMES;
const timesOfDay = ['Morning', 'Afternoon', 'Evening', 'Night'];

export default function PredictionForm({ onResult }) {
    const [district, setDistrict] = useState(districts[0]);
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [timeOfDay, setTimeOfDay] = useState('Night');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        
        try {
            const data = await forecastService.predict(district, date, timeOfDay);
            onResult(data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to get prediction');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full">
            <h2 className="text-xl font-bold mb-4 text-slate-800">Risk Prediction Form</h2>
            {error && <div className="text-red-600 mb-4 text-sm">{error}</div>}
            
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">District</label>
                    <select 
                        value={district} 
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-4 py-2 text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                        {districts.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                </div>
                
                <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Date</label>
                    <input 
                        type="date" 
                        value={date} 
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-4 py-2 text-slate-800 focus:outline-none focus:border-indigo-500"
                        required
                    />
                </div>
                
                <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Time of Day</label>
                    <select 
                        value={timeOfDay} 
                        onChange={(e) => setTimeOfDay(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-4 py-2 text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                        {timesOfDay.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                </div>
                
                <button 
                    type="submit" 
                    disabled={loading}
                    className="w-full mt-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg flex items-center justify-center transition-colors disabled:opacity-50"
                >
                    {loading ? <Loader2 className="animate-spin mr-2" size={20} /> : 'Predict Risk'}
                </button>
            </form>
        </div>
    );
}
