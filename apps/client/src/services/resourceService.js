import { api } from './authService';

/**
 * Module 9 — Equipment and vehicle inventory. Allocation and return are
 * separate steps so the ledger always shows who holds what.
 */
const resourceService = {
    list: (params) => api.get('/resources', { params }).then(r => r.data),
    create: (data) => api.post('/resources', data).then(r => r.data),
    update: (id, data) => api.put(`/resources/${id}`, data).then(r => r.data),

    allocate: (id, data) => api.post(`/resources/${id}/allocate`, data).then(r => r.data),
    returnItem: (id, data) => api.post(`/resources/${id}/return`, data).then(r => r.data),

    history: (resourceId) => api.get(`/resources/${resourceId}/history`).then(r => r.data),
    allHistory: (params) => api.get('/resources/history', { params }).then(r => r.data),
    options: () => api.get('/resources/options').then(r => r.data)
};

export default resourceService;
