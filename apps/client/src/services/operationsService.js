import { api } from './authService';

/**
 * Module 8 — Field Operations Command Center
 */
const operationsService = {
    listMissions: (params) => api.get('/operations', { params }).then(r => r.data),
    getMission: (id) => api.get(`/operations/${id}`).then(r => r.data),
    createMission: (data) => api.post('/operations', data).then(r => r.data),
    updateMission: (id, data) => api.put(`/operations/${id}`, data).then(r => r.data),
    deleteMission: (id) => api.delete(`/operations/${id}`).then(r => r.data),

    deployOfficer: (missionId, data) => api.post(`/operations/${missionId}/officers`, data).then(r => r.data),
    recallOfficer: (missionId, officerId) =>
        api.delete(`/operations/${missionId}/officers/${officerId}`).then(r => r.data),

    liveLocations: (params) => api.get('/operations/locations', { params }).then(r => r.data),
    recordLocation: (data) => api.post('/operations/locations', data).then(r => r.data),

    submitReport: (missionId, data) => api.post(`/operations/${missionId}/report`, data).then(r => r.data),
    updateReport: (reportId, data) => api.put(`/operations/reports/${reportId}`, data).then(r => r.data),
    reviewReport: (reportId, data) => api.post(`/operations/reports/${reportId}/review`, data).then(r => r.data),
    listReports: () => api.get('/operations/reports').then(r => r.data),

    // Encrypted field radio
    getMessages: (missionId) => api.get('/operations/messages', { params: { missionId } }).then(r => r.data),
    sendMessage: (data) => api.post('/operations/messages', data).then(r => r.data),

    // The signed-in officer's own field picture
    myDeployments: () => api.get('/operations/my-deployments').then(r => r.data),

    stats: () => api.get('/operations/stats').then(r => r.data),
    options: () => api.get('/operations/options').then(r => r.data)
};

export default operationsService;
