import { api } from './authService';
import { saveBlob } from './vaultService';

/**
 * Module 10 — Secure Inter-Agency Communication
 *
 * Message bodies travel as JSON over the authenticated API; the server seals
 * them with AES-256-CBC before they reach PostgreSQL and opens them again
 * for a member of the channel, so the client never handles key material.
 *
 * Attachments are pushed as multipart form data and pulled back as a Blob —
 * the vault's download rules apply here too: a bare link would be refused
 * without a session token.
 */
const communicationService = {
    options: () => api.get('/communications/options').then(r => r.data),

    channels: () => api.get('/communications/channels').then(r => r.data),
    channel: (id) => api.get(`/communications/channels/${id}`).then(r => r.data),
    createChannel: (data) => api.post('/communications/channels', data).then(r => r.data),
    addMember: (id, data) =>
        api.post(`/communications/channels/${id}/members`, data).then(r => r.data),
    removeMember: (id, userId) =>
        api.delete(`/communications/channels/${id}/members/${userId}`).then(r => r.data),

    messages: (id, params) =>
        api.get(`/communications/channels/${id}/messages`, { params }).then(r => r.data),
    markRead: (id) => api.post(`/communications/channels/${id}/read`).then(r => r.data),
    acknowledge: (messageId, state = 'delivered') =>
        api.post(`/communications/messages/${messageId}/receipts`, { state }).then(r => r.data),

    /** Send text, an attachment, or both, in one multipart request. */
    send: (id, { text, priority, classification, file }) => {
        const form = new FormData();
        if (text) form.append('text', text);
        if (priority) form.append('priority', priority);
        if (classification) form.append('classification', classification);
        if (file) form.append('file', file);
        return api.post(`/communications/channels/${id}/messages`, form, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(r => r.data);
    },

    broadcast: (data) => api.post('/communications/broadcast', data).then(r => r.data),

    download: (attachmentId, fallbackName) =>
        api.get(`/communications/attachments/${attachmentId}`, { responseType: 'blob' })
            .then(r => saveBlob(r.data, fallbackName || 'attachment')),

    verify: (attachmentId) =>
        api.get(`/communications/attachments/${attachmentId}/verify`).then(r => r.data)
};

export default communicationService;
