import { api } from './authService';

const profilerService = {
    getOffenders: async (filters) => {
        const res = await api.get('/profiler/offenders', { params: filters });
        return res.data;
    },
    getOffenderById: async (id) => {
        const res = await api.get(`/profiler/offenders/${id}`);
        return res.data;
    },
    createOffender: async (data) => {
        const res = await api.post('/profiler/offenders', data);
        return res.data;
    },
    updateOffender: async (id, data) => {
        const res = await api.put(`/profiler/offenders/${id}`, data);
        return res.data;
    },
    addOffense: async (id, data) => {
        const res = await api.post(`/profiler/offenders/${id}/offenses`, data);
        return res.data;
    },
    scoreRisk: async (id) => {
        const res = await api.post(`/profiler/offenders/${id}/score-risk`);
        return res.data;
    },
    getNetwork: async (id) => {
        const res = await api.get(`/profiler/offenders/${id}/network`);
        return res.data;
    },
    getWatchlist: async (filters) => {
        const res = await api.get('/profiler/watchlist', { params: filters });
        return res.data;
    },
    updateWatchlistStatus: async (id, status) => {
        const res = await api.put(`/profiler/watchlist/${id}`, { status });
        return res.data;
    },
    addAssociation: async (id, data) => {
        const res = await api.post(`/profiler/offenders/${id}/associations`, data);
        return res.data;
    },
    getTimeline: async (id) => {
        const res = await api.get(`/profiler/offenders/${id}/timeline`);
        return res.data;
    }
};

export default profilerService;