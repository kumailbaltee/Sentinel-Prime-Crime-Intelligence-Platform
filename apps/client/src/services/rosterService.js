import { api } from './authService';

/**
 * Module 9 — Duty roster. An Officer only ever reads their own shifts;
 * scheduling is a command decision enforced by the API.
 */
const rosterService = {
    listShifts: (params) => api.get('/roster', { params }).then(r => r.data),
    createShift: (data) => api.post('/roster', data).then(r => r.data),
    updateShift: (id, data) => api.put(`/roster/${id}`, data).then(r => r.data),
    cancelShift: (id) => api.delete(`/roster/${id}`).then(r => r.data),
    options: () => api.get('/roster/options').then(r => r.data)
};

export default rosterService;
