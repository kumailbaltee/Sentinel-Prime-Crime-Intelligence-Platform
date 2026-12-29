import { api } from './authService';

const threatService = {
    submitReport: async (title, content, related_case_id) => {
        const res = await api.post('/threat/reports', { title, content, related_case_id });
        return res.data;
    },
    getReports: async (filters = {}) => {
        const res = await api.get('/threat/reports', { params: filters });
        return res.data;
    },
    getReportById: async (id) => {
        const res = await api.get(`/threat/reports/${id}`);
        return res.data;
    },
    updateReport: async (id, data) => {
        const res = await api.put(`/threat/reports/${id}`, data);
        return res.data;
    },
    deleteReport: async (id) => {
        const res = await api.delete(`/threat/reports/${id}`);
        return res.data;
    },
    getThreatTrends: async () => {
        const res = await api.get('/threat/trends');
        return res.data;
    },
    reAnalyzeReport: async (id) => {
        const res = await api.post(`/threat/reports/${id}/reanalyze`);
        return res.data;
    },
    getRecurringPatterns: async () => {
        const res = await api.get('/threat/recurring-patterns');
        return res.data;
    },
};

export default threatService;