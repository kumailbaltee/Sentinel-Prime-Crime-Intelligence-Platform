import { api } from './authService';
import { saveBlob } from './vaultService';

/**
 * Module 12 — Command Intelligence Dashboard
 *
 * Every figure comes from an aggregation endpoint; nothing is calculated in
 * the browser, so two clients with the same filters always see the same
 * numbers. `report` asks the server for the real PDF and hands the bytes to
 * the browser's download manager.
 */
const commandDashboardService = {
    options: () => api.get('/command-dashboard/options').then(r => r.data),
    overview: (params) => api.get('/command-dashboard/overview', { params }).then(r => r.data),

    trends: (params) => api.get('/command-dashboard/trends', { params }).then(r => r.data),
    hotspots: (params) => api.get('/command-dashboard/hotspots', { params }).then(r => r.data),
    cases: (params) => api.get('/command-dashboard/cases', { params }).then(r => r.data),
    deployment: (params) => api.get('/command-dashboard/deployment', { params }).then(r => r.data),
    operations: (params) => api.get('/command-dashboard/operations', { params }).then(r => r.data),
    performance: (params) => api.get('/command-dashboard/performance', { params }).then(r => r.data),
    coverage: (params) => api.get('/command-dashboard/coverage', { params }).then(r => r.data),

    /** Download the analytical report as a PDF. */
    report: (params) =>
        api.get('/command-dashboard/report', {
            params: { ...params, format: 'pdf' },
            responseType: 'blob'
        }).then(r => saveBlob(r.data, `sentinel-prime-command-report.pdf`))
};

export default commandDashboardService;
