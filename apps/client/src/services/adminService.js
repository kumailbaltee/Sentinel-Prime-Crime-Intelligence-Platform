import { api } from './authService';

const adminService = {
    getUsers: async (params) => {
        const res = await api.get('/admin/users', { params });
        // Handle both response shapes:
        // server/ returns a plain array: [{ id, name, email, role, is_active }]
        // backend/ returns: { success: true, users: [...] }
        if (Array.isArray(res.data)) return res.data;
        if (res.data && Array.isArray(res.data.users)) return res.data.users;
        return [];
    },
    createUser: async (userData) => {
        const res = await api.post('/admin/users', userData);
        return res.data;
    },
    updateUserStatus: async (id, isActive) => {
        const res = await api.put(`/admin/users/${id}/status`, { is_active: isActive });
        return res.data;
    },
    getSystemHealth: async () => {
        const res = await api.get('/admin/health');
        return res.data;
    },
    getUser: async (id) => {
        const res = await api.get(`/admin/users/${id}`);
        return res.data;
    },
    updateUserRole: async (id, role) => {
        const res = await api.put(`/admin/users/${id}/role`, { role });
        return res.data;
    },
    /** The access requests waiting for an administrator's decision. */
    getAccessRequests: async (status = 'pending') => {
        const res = await api.get('/admin/requests', { params: { status } });
        return res.data;
    },
    /** Grant the requested role to the account. */
    approveRequest: async (id, note) => {
        const res = await api.post(`/admin/requests/${id}/approve`, { note });
        return res.data;
    },
    /** Refuse the request and disable the account. */
    rejectRequest: async (id, note) => {
        const res = await api.post(`/admin/requests/${id}/reject`, { note });
        return res.data;
    }
};

export default adminService;
