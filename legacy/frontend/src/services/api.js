import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sentinel_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('sentinel_refresh_token');
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_URL}/auth/refresh-token`, { token: refreshToken });
          if (res.data.success) {
            localStorage.setItem('sentinel_token', res.data.token);
            api.defaults.headers.common['Authorization'] = `Bearer ${res.data.token}`;
            return api(originalRequest);
          }
        } catch (refreshError) {
          localStorage.removeItem('sentinel_token');
          localStorage.removeItem('sentinel_refresh_token');
          window.location.href = '/login';
        }
      } else {
        localStorage.removeItem('sentinel_token');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authService = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  verifyLoginMFA: (userId, otpCode) => api.post('/auth/verify-login-mfa', { userId, otpCode }),
  register: (data) => api.post('/auth/register', data),
  verifyOTP: (userId, otpCode) => api.post('/auth/verify-otp', { userId, otpCode }),
  getProfile: () => api.get('/auth/profile'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  getAuditLogs: (params) => api.get('/auth/audit-logs', { params }),
};

export const dashboardService = {
  getStats: () => api.get('/dashboard/stats'),
};

export const forecastService = {
  predict: (data) => api.post('/crime-forecast/predict', data),
  getPredictions: () => api.get('/crime-forecast/predictions'),
  getHeatmap: () => api.get('/crime-forecast/heatmap'),
  getModelPerformance: () => api.get('/crime-forecast/model-performance'),
  getPatrolRecommendations: () => api.get('/crime-forecast/patrol-recommendations'),
  getTrends: () => api.get('/crime-forecast/trends'),
  resolveAlert: (alertID) => api.put(`/crime-forecast/alerts/${alertID}/resolve`),
};

export const threatService = {
  submit: (data) => api.post('/threats/submit', data),
  getReports: (params) => api.get('/threats/reports', { params }),
  getTrends: () => api.get('/threats/trends'),
  getCorrelation: () => api.get('/threats/correlation'),
  deleteReport: (id) => api.delete(`/threats/${id}`),
};

export const profilerService = {
  getOffenders: (params) => api.get('/profiler/offenders', { params }),
  createOffender: (data) => api.post('/profiler/offenders', data),
  getDetail: (id) => api.get(`/profiler/offenders/${id}`),
  getWatchlist: () => api.get('/profiler/watchlist'),
  scoreRisk: (id) => api.post(`/profiler/offenders/${id}/score-risk`),
  getNetwork: (id) => api.get(`/profiler/offenders/${id}/network`),
  getAnalytics: () => api.get('/profiler/analytics'),
  softDelete: (id) => api.put(`/profiler/offenders/${id}/delete`),
};

export const registryService = {
  getCrimes: (params) => api.get('/registry/crimes', { params }),
  createCrime: (data) => api.post('/registry/crimes', data),
  getCrimeDetail: (id) => api.get(`/registry/crimes/${id}`),
  updateCrime: (id, data) => api.put(`/registry/crimes/${id}`, data),
  deleteCrime: (id) => api.delete(`/registry/crimes/${id}`),
  getStats: () => api.get('/registry/stats'),
  uploadPhoto: (offenderID, formData) => api.post(`/registry/offenders/${offenderID}/photo`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  exportCSV: () => api.get('/registry/export/csv', { responseType: 'blob' }),
  importCSV: (csvData) => api.post('/registry/import/csv', { csvData }),
};

export const caseService = {
  getCases: (params) => api.get('/cases', { params }),
  createCase: (data) => api.post('/cases', data),
  getDetail: (id) => api.get(`/cases/${id}`),
  updateStatus: (id, status) => api.put(`/cases/${id}/status`, { status }),
  transferCase: (id, data) => api.put(`/cases/${id}/transfer`, data),
  deleteCase: (id) => api.delete(`/cases/${id}`),
  uploadEvidence: (id, formData) => api.post(`/cases/${id}/evidence`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  addTask: (id, data) => api.post(`/cases/${id}/tasks`, data),
  updateTask: (taskId, data) => api.put(`/cases/tasks/${taskId}`, data),
  addMilestone: (id, data) => api.post(`/cases/${id}/milestones`, data),
  addWitness: (id, data) => api.post(`/cases/${id}/witnesses`, data),
  exportCaseSummary: (id) => api.get(`/cases/${id}/report`, { responseType: 'blob' }),
};

export const userService = {
  getUsers: () => api.get('/users'),
  createUser: (data) => api.post('/auth/register', data),
  toggleStatus: (id, status) => api.put(`/users/${id}/status`, { status }),
};

export const documentService = {
  getPending: () => api.get('/documents/pending'),
  reviewDocument: (id, data) => api.put(`/documents/${id}/review`, data),
  submitDocument: (data) => api.post('/documents/submit', data),
};

export const vaultService = {
  getEvidence: (params) => api.get('/vault', { params }),
  getStats: () => api.get('/vault/stats'),
  getOptions: () => api.get('/vault/options'),
  getDetails: (id) => api.get(`/vault/${id}`),
  uploadEvidence: (formData) => api.post('/vault/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  downloadFile: (id) => api.get(`/vault/${id}/download`, { responseType: 'blob' }),
  verifyIntegrity: (id) => api.post(`/vault/${id}/verify`),
  transferCustody: (id, data) => api.post(`/vault/${id}/transfer`, data),
  uploadNewVersion: (id, formData) => api.post(`/vault/${id}/new-version`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  downloadReport: (id) => api.get(`/vault/${id}/report`, { responseType: 'blob' }),
};

export default api;
