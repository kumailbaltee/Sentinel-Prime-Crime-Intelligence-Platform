import { api } from './authService';

/**
 * Module 7 — Digital Evidence Vault
 *
 * `download` / `certificate` fetch through the authenticated API client and
 * return a Blob: the vault refuses any request without a session token, so a
 * bare `<a href>` would be refused with a 401. `saveBlob` then hands the
 * bytes to the browser's download manager with the server's file name.
 */
const vaultService = {
    list: (params) => api.get('/vault', { params }).then(r => r.data),
    stats: () => api.get('/vault/stats').then(r => r.data),
    options: () => api.get('/vault/options').then(r => r.data),
    get: (id) => api.get(`/vault/${id}`).then(r => r.data),
    mine: () => api.get('/vault/mine').then(r => r.data),
    upload: (formData, onProgress) =>
        api.post('/vault/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: onProgress
        }).then(r => r.data),
    uploadVersion: (id, formData) =>
        api.post(`/vault/${id}/new-version`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(r => r.data),
    verify: (id) => api.post(`/vault/${id}/verify`).then(r => r.data),
    transfer: (id, payload) => api.post(`/vault/${id}/transfer`, payload).then(r => r.data),
    remove: (id) => api.delete(`/vault/${id}`).then(r => r.data),

    // Authenticated file retrieval — the session token travels with the
    // request, so the vault's access control still applies.
    download: (id) =>
        api.get(`/vault/${id}/download`, { responseType: 'blob' }).then(r => ({
            blob: r.data,
            // null (not a placeholder) when the header is unavailable, so the
            // caller can fall back to the catalogue's original file name
            // instead of saving every evidence item as `evidence.bin`.
            filename: filenameFromDisposition(r.headers['content-disposition'], null)
        })),
    certificate: (id, format = 'pdf') =>
        api.get(`/vault/${id}/report`, {
            params: { format },
            responseType: 'blob'
        }).then(r => ({
            blob: r.data,
            filename: filenameFromDisposition(
                r.headers['content-disposition'],
                `certificate-${id}.pdf`
            )
        })),

    downloadUrl: (id) => `${api.defaults.baseURL}/vault/${id}/download`,
    certificateUrl: (id, format = 'pdf') =>
        `${api.defaults.baseURL}/vault/${id}/report?format=${encodeURIComponent(format)}`
};

/** Pull the file name out of a Content-Disposition header. */
function filenameFromDisposition(header, fallback) {
    if (!header) return fallback;
    const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
    if (star) {
        try { return decodeURIComponent(star[1].trim()); } catch (_) { /* fall through */ }
    }
    const plain = /filename="?([^";]+)"?/i.exec(header);
    return plain ? plain[1].trim() : fallback;
}

/** Extensions the browser associates with the MIME types the vault stores. */
const MIME_EXTENSION = {
    'application/pdf': '.pdf',
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'video/mp4': '.mp4',
    'video/quicktime': '.mov',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
    'text/plain': '.txt',
    'text/csv': '.csv',
    'application/zip': '.zip'
};

/**
 * Hand a Blob to the browser's download manager.
 *
 * Two details decide whether the file opens after it lands: the name it is
 * saved under, and the type the Blob claims. Both are normalised here so a
 * PDF always arrives as `something.pdf` of type `application/pdf`, whatever
 * the transport did to the headers along the way.
 */
export function saveBlob(blob, filename) {
    if (!blob) return;

    let name = filename || 'download';
    let type = blob.type || '';

    // No extension on the name — take one from the declared MIME type.
    if (!/\.[A-Za-z0-9]{1,8}$/.test(name)) {
        const ext = MIME_EXTENSION[type.split(';')[0].trim().toLowerCase()];
        if (ext) name += ext;
    }

    // A PDF saved with a stale or missing Blob type would be handed to the
    // browser as plain text; re-wrap it so the reader gets the right type.
    if (/\.pdf$/i.test(name) && type.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
        blob = new Blob([blob], { type: 'application/pdf' });
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default vaultService;
