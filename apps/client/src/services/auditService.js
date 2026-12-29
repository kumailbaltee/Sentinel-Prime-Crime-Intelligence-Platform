import { api } from './authService';

/**
 * Module 1 — Secure Access & Identity Management (audit trail)
 */
const auditService = {
    logs: (params) => api.get('/audit/logs', { params }).then(r => r.data),
    stats: () => api.get('/audit/stats').then(r => r.data),
    options: () => api.get('/audit/options').then(r => r.data),
    loginActivity: (limit = 50) => api.get('/audit/login-activity', { params: { limit } }).then(r => r.data),
    anomalies: (params) => api.get('/audit/anomalies', { params }).then(r => r.data),
    myActivity: () => api.get('/audit/my-activity').then(r => r.data)
};

export default auditService;
