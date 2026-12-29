import { api } from './authService';

const registryService = {
    getCriminals: async (filters) => {
        const res = await api.get('/registry/criminals', { params: filters });
        return res.data;
    },
    searchCriminals: async (filters) => {
        const res = await api.get('/registry/criminals/search', { params: filters });
        return res.data;
    },
    getCriminalById: async (id) => {
        const res = await api.get(`/registry/criminals/${id}`);
        return res.data;
    },
    createCriminal: async (data) => {
        const res = await api.post('/registry/criminals', data);
        return res.data;
    },
    updateCriminal: async (id, data) => {
        const res = await api.put(`/registry/criminals/${id}`, data);
        return res.data;
    },
    deleteCriminal: async (id) => {
        const res = await api.delete(`/registry/criminals/${id}`);
        return res.data;
    },
    getRegistryStats: async () => {
        const res = await api.get('/registry/criminals/stats');
        return res.data;
    },
    addArrestRecord: async (criminalId, data) => {
        const res = await api.post(`/registry/criminals/${criminalId}/arrests`, data);
        return res.data;
    },
    addConvictionRecord: async (criminalId, data) => {
        const res = await api.post(`/registry/criminals/${criminalId}/convictions`, data);
        return res.data;
    },
    getCriminalAuditLog: async (criminalId) => {
        const res = await api.get(`/registry/criminals/${criminalId}/audit-log`);
        return res.data;
    }
};

export default registryService;