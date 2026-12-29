import { api } from './authService';

/**
 * Module 11 — Emergency Response & Alert System
 *
 * `raise` and `pushLocation` carry coordinates the browser obtained from
 * `navigator.geolocation` — the client never computes a position of its own,
 * and a refusal to share a location still raises the alert with no fix
 * rather than inventing one.
 */
const emergencyService = {
    options: () => api.get('/emergency/options').then(r => r.data),
    list: (params) => api.get('/emergency', { params }).then(r => r.data),
    get: (id) => api.get(`/emergency/${id}`).then(r => r.data),
    stats: () => api.get('/emergency/stats').then(r => r.data),

    raise: (data) => api.post('/emergency', data).then(r => r.data),
    pushLocation: (id, data) =>
        api.post(`/emergency/${id}/location`, data).then(r => r.data),

    acknowledge: (id) => api.put(`/emergency/${id}/acknowledge`).then(r => r.data),
    respond: (id) => api.put(`/emergency/${id}/respond`).then(r => r.data),
    resolve: (id, data) => api.put(`/emergency/${id}/resolve`, data || {}).then(r => r.data)
};

export default emergencyService;
