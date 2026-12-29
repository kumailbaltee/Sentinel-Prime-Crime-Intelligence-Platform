import { api } from './authService';

/**
 * Module 9 — Personnel: officer profiles, service records and metrics.
 *
 * Profiles are the registered accounts themselves — there is no second
 * identity system, and no response ever contains credential material.
 */
const personnelService = {
    myProfile: () => api.get('/personnel/me').then(r => r.data),

    listOfficers: (params) => api.get('/personnel/officers', { params }).then(r => r.data),
    getOfficer: (id) => api.get(`/personnel/officers/${id}`).then(r => r.data),
    updateOfficer: (id, data) => api.put(`/personnel/officers/${id}`, data).then(r => r.data),
    addServiceRecord: (id, data) => api.post(`/personnel/officers/${id}/service-records`, data).then(r => r.data),

    options: () => api.get('/personnel/options').then(r => r.data),
    metrics: (params) => api.get('/personnel/metrics', { params }).then(r => r.data)
};

export default personnelService;
