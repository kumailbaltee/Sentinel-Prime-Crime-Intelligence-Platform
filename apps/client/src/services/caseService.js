import { api } from './authService';

const caseService = {
    getCases:          (filters) => api.get('/cases', { params: filters }).then(r => r.data),
    getCaseById:       (id)      => api.get(`/cases/${id}`).then(r => r.data),
    // Legacy JSON registration — kept for callers that attach no files.
    createCase:        (data)    => api.post('/cases', data).then(r => r.data),

    // ── FIR registration & the officer's own registered reports ──────────
    // submitFIR / updateCase take a FormData so supporting material
    // (documents, photographs, medical reports, CCTV/electronic records)
    // travels with the report — the server seals every file in the vault.
    submitFIR:         (formData) =>
        api.post('/cases', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
    getMyFIRs:         (params)  => api.get('/cases/mine', { params }).then(r => r.data),
    updateCase:        (id, formData) =>
        api.put(`/cases/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
    deleteCase:        (id)      => api.delete(`/cases/${id}`).then(r => r.data),

    updateCaseStatus:  (id, status) => api.put(`/cases/${id}/status`, { status }).then(r => r.data),
    assignOfficer:     (caseId, officerData) => api.post(`/cases/${caseId}/officers`, officerData).then(r => r.data),
    removeOfficer:     (caseId, officerId) => api.delete(`/cases/${caseId}/officers/${officerId}`).then(r => r.data),
    addMilestone:      (caseId, data)    => api.post(`/cases/${caseId}/milestones`, data).then(r => r.data),
    updateMilestone:   (caseId, milestoneId, data) => api.put(`/cases/${caseId}/milestones/${milestoneId}`, data).then(r => r.data),
    linkEvidence:      (caseId, body)    => api.post(`/cases/${caseId}/evidence`, body).then(r => r.data),
    linkCriminal:      (caseId, criminalId) => api.post(`/cases/${caseId}/criminals`, { criminal_id: criminalId }).then(r => r.data),
    getLinkedCriminals: (caseId) => api.get(`/cases/${caseId}/criminals`).then(r => r.data),
    getCaseTimeline:   (caseId) => api.get(`/cases/${caseId}/timeline`).then(r => r.data),
    generateReport:    (caseId, format) => api.get(`/cases/${caseId}/report`, { params: { format } }).then(r => r.data),
    getCaseStats:      ()        => api.get('/cases/stats').then(r => r.data),
};
export default caseService;