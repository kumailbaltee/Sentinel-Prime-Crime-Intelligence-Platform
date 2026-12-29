import { api } from './authService';

const forecastService = {
    predict: async (district, date, timeOfDay) => {
        const res = await api.post('/forecast/predict', { district, date, time_of_day: timeOfDay });
        return res.data;
    },
    getHotspots: async () => {
        const res = await api.get('/forecast/hotspots');
        return res.data;
    },
    getPredictionHistory: async (filters) => {
        const res = await api.get('/forecast/history', { params: filters });
        return res.data;
    },
    getRiskAlerts: async (status = 'active') => {
        const res = await api.get('/forecast/alerts', { params: { status } });
        return res.data;
    },
    resolveAlert: async (alertId) => {
        const res = await api.put(`/forecast/alerts/${alertId}/resolve`);
        return res.data;
    },
    getModelMetrics: async () => {
        const res = await api.get('/forecast/metrics');
        return res.data;
    },
    getPatrolRecommendations: async () => {
        const res = await api.get('/forecast/patrol-recommendations');
        return res.data;
    }
};

export default forecastService;