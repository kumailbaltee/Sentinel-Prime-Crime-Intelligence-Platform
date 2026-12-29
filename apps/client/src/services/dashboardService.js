import { api } from './authService';

/**
 * Aggregated command overview spanning Modules 1-8.
 */
const dashboardService = {
    getStats: () => api.get('/dashboard/stats').then(r => r.data)
};

export default dashboardService;
