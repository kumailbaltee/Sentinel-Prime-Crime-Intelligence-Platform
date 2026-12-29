import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import adminService from '../services/adminService';
import { useAuth } from '../context/AuthContext';
import {
    UserPlus, ToggleLeft, ToggleRight, UserCheck, UserX,
    Shield, Mail, Key, User, X, Loader2, AlertCircle, Users
} from 'lucide-react';

const ROLES = ['Admin', 'Commander', 'Analyst', 'Officer'];

export default function UserManagement() {
    const { user: currentUser } = useAuth();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [successMsg, setSuccessMsg] = useState(null);
    const [changingRole, setChangingRole] = useState(null);

    const [showModal, setShowModal] = useState(false);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('Officer');
    const [submitting, setSubmitting] = useState(false);
    const [modalError, setModalError] = useState(null);

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        try {
            const data = await adminService.getUsers();
            setUsers(data);
            setError(null);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load users.');
        } finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchUsers(); }, [fetchUsers]);

    useEffect(() => {
        if (successMsg) { const t = setTimeout(() => setSuccessMsg(null), 5000); return () => clearTimeout(t); }
    }, [successMsg]);
    useEffect(() => {
        if (error) { const t = setTimeout(() => setError(null), 8000); return () => clearTimeout(t); }
    }, [error]);

    const handleToggleStatus = async (userToUpdate) => {
        if (currentUser?.id === userToUpdate.id) { setError("You cannot deactivate your own account."); return; }
        const newStatus = !userToUpdate.is_active;
        try {
            await adminService.updateUserStatus(userToUpdate.id, newStatus);
            setSuccessMsg(`Successfully ${newStatus ? 'activated' : 'deactivated'} ${userToUpdate.name}.`);
            setUsers(prev => prev.map(u => u.id === userToUpdate.id ? { ...u, is_active: newStatus } : u));
        } catch (err) { setError(err.response?.data?.error || 'Failed to update user status.'); }
    };

    /**
     * Change the role of a registered account. This is the only way an
     * account acquires a role beyond the one it registered with.
     */
    const handleChangeRole = async (userToUpdate, newRole) => {
        if (userToUpdate.role === newRole) return;
        setChangingRole(userToUpdate.id);
        try {
            await adminService.updateUserRole(userToUpdate.id, newRole);
            setSuccessMsg(`${userToUpdate.name} is now a ${newRole}.`);
            setUsers(prev => prev.map(u => u.id === userToUpdate.id ? { ...u, role: newRole } : u));
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update the role.');
        } finally {
            setChangingRole(null);
        }
    };

    const handleAddUser = async (e) => {
        e.preventDefault();
        setModalError(null);
        setSubmitting(true);
        if (!name.trim() || !email.trim() || !password.trim()) {
            setModalError('All fields are required.');
            setSubmitting(false);
            return;
        }
        try {
            await adminService.createUser({ name, email, password, role });
            setSuccessMsg(`User ${name} created successfully.`);
            setShowModal(false);
            setName(''); setEmail(''); setPassword(''); setRole('Officer');
            fetchUsers();
        } catch (err) { setModalError(err.response?.data?.error || 'Failed to create user.'); }
        finally { setSubmitting(false); }
    };

    const ROLE_STYLE = {
        Admin:     { bg: 'var(--accent-soft)',  color: '#818cf8', border: 'var(--accent-border)' },
        Commander: { bg: 'var(--warning-soft)',  color: 'var(--warning)', border: 'var(--warning-border)' },
        Analyst:   { bg: 'var(--teal-soft)',   color: 'var(--teal)', border: 'var(--teal-border)' },
        Officer:   { bg: 'var(--bg-elevated)', color: 'var(--text-muted)', border: 'var(--border)' },
    };

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Users size={16} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    USER MANAGEMENT
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Manage platform operators, system roles, and account access permissions
                            </p>
                        </div>
                        <button
                            onClick={() => { setModalError(null); setShowModal(true); }}
                            className="sp-btn-primary"
                        >
                            <UserPlus size={14} /> Add Operator
                        </button>
                    </div>

                    {/* Alerts */}
                    {successMsg && (
                        <div className="alert-success mb-4 animate-fade-in">
                            <UserCheck size={16} style={{ flexShrink: 0 }} />
                            {successMsg}
                        </div>
                    )}
                    {error && (
                        <div className="alert-error mb-4 animate-fade-in">
                            <AlertCircle size={16} style={{ flexShrink: 0 }} />
                            {error}
                        </div>
                    )}

                    {/* Table */}
                    <div className="sp-card overflow-hidden">
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-3">
                                <Loader2 size={28} style={{ color: 'var(--accent)' }} className="animate-spin" />
                                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Fetching operators...</span>
                            </div>
                        ) : users.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16">
                                <UserX size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No operators registered yet.</span>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="sp-table">
                                    <thead>
                                        <tr>
                                            <th>Operator</th>
                                            <th>Email</th>
                                            <th>Role</th>
                                            <th>Status</th>
                                            <th style={{ textAlign: 'right' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.map(u => {
                                            const isSelf = currentUser?.id === u.id;
                                            const rs = ROLE_STYLE[u.role] || ROLE_STYLE.Officer;
                                            return (
                                                <tr key={u.id}>
                                                    {/* Name */}
                                                    <td>
                                                        <div className="flex items-center gap-3">
                                                            <div
                                                                className="flex items-center justify-center font-bold flex-shrink-0"
                                                                style={{
                                                                    width: 32, height: 32,
                                                                    background: 'var(--accent-soft)',
                                                                    border: '1px solid var(--accent-soft)',
                                                                    borderRadius: '50%',
                                                                    fontSize: 12,
                                                                    color: 'var(--accent)',
                                                                }}
                                                            >
                                                                {u.name?.charAt(0)?.toUpperCase()}
                                                            </div>
                                                            <div>
                                                                <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 13 }}>
                                                                    {u.name}
                                                                    {isSelf && (
                                                                        <span
                                                                            style={{
                                                                                marginLeft: 6,
                                                                                fontSize: 9,
                                                                                fontWeight: 700,
                                                                                padding: '1px 6px',
                                                                                background: 'var(--info-soft)',
                                                                                color: 'var(--info)',
                                                                                border: '1px solid var(--info-border)',
                                                                                borderRadius: 3,
                                                                                letterSpacing: '0.06em',
                                                                            }}
                                                                        >
                                                                            YOU
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Email */}
                                                    <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted)' }}>
                                                        {u.email}
                                                    </td>

                                                    {/* Role */}
                                                    <td>
                                                        {isSelf || u.approval_status === 'pending' ? (
                                                            <span
                                                                className="inline-flex items-center gap-1"
                                                                style={{
                                                                    fontSize: 10,
                                                                    fontWeight: 700,
                                                                    padding: '3px 8px',
                                                                    borderRadius: 4,
                                                                    letterSpacing: '0.04em',
                                                                    background: rs.bg,
                                                                    color: rs.color,
                                                                    border: `1px solid ${rs.border}`,
                                                                }}
                                                                title={u.approval_status === 'pending'
                                                                    ? 'The role is granted when the access request is approved'
                                                                    : undefined}
                                                            >
                                                                <Shield size={10} />
                                                                {u.approval_status === 'pending' && u.requested_role
                                                                    ? `${u.requested_role} (requested)`
                                                                    : u.role}
                                                            </span>
                                                        ) : (
                                                            <select
                                                                value={u.role}
                                                                onChange={(e) => handleChangeRole(u, e.target.value)}
                                                                disabled={changingRole === u.id}
                                                                className="sp-input"
                                                                style={{
                                                                    fontSize: 11,
                                                                    padding: '5px 8px',
                                                                    width: 'auto',
                                                                    background: rs.bg,
                                                                    color: rs.color,
                                                                    borderColor: rs.border,
                                                                    fontWeight: 700,
                                                                }}
                                                                title="Change this account's role"
                                                            >
                                                                {ROLES.map(r => (
                                                                    <option key={r} value={r}
                                                                        style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', fontWeight: 500 }}>
                                                                        {r}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        )}
                                                    </td>

                                                    {/* Status */}
                                                    <td>
                                                        {u.approval_status === 'pending' ? (
                                                            <span
                                                                className="inline-flex items-center gap-1.5 badge-high"
                                                                style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 4, letterSpacing: '0.04em' }}
                                                            >
                                                                Awaiting approval
                                                            </span>
                                                        ) : u.approval_status === 'rejected' ? (
                                                            <span
                                                                className="inline-flex items-center gap-1.5 badge-inactive"
                                                                style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 4, letterSpacing: '0.04em' }}
                                                            >
                                                                Refused
                                                            </span>
                                                        ) : (
                                                            <span
                                                                className={`inline-flex items-center gap-1.5 ${u.is_active ? 'badge-active' : 'badge-inactive'}`}
                                                                style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 4, letterSpacing: '0.04em' }}
                                                            >
                                                                <span
                                                                    style={{
                                                                        width: 5, height: 5,
                                                                        borderRadius: '50%',
                                                                        background: u.is_active ? 'var(--success)' : 'var(--danger)',
                                                                        boxShadow: u.is_active ? '0 0 4px var(--success)' : '0 0 4px var(--danger)',
                                                                    }}
                                                                />
                                                                {u.is_active ? 'Active' : 'Inactive'}
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Actions */}
                                                    <td style={{ textAlign: 'right' }}>
                                                        <button
                                                            onClick={() => handleToggleStatus(u)}
                                                            disabled={isSelf}
                                                            className="inline-flex items-center gap-1.5"
                                                            style={{
                                                                fontSize: 11,
                                                                fontWeight: 600,
                                                                padding: '5px 12px',
                                                                borderRadius: 5,
                                                                border: '1px solid',
                                                                cursor: isSelf ? 'not-allowed' : 'pointer',
                                                                opacity: isSelf ? 0.4 : 1,
                                                                transition: 'all 0.2s',
                                                                background: isSelf ? 'transparent'
                                                                    : u.is_active ? 'var(--accent-soft)' : 'var(--success-soft)',
                                                                color: isSelf ? 'var(--text-muted)'
                                                                    : u.is_active ? 'var(--danger)' : 'var(--success)',
                                                                borderColor: isSelf ? 'var(--border)'
                                                                    : u.is_active ? 'var(--accent-border)' : 'var(--success-border)',
                                                            }}
                                                            title={isSelf ? 'Cannot disable yourself' : u.is_active ? 'Deactivate user' : 'Activate user'}
                                                        >
                                                            {u.is_active
                                                                ? <><ToggleRight size={14} /> Disable</>
                                                                : <><ToggleLeft size={14} /> Enable</>
                                                            }
                                                        </button>
                                                    </td>                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {/* Add Operator Modal */}
            {showModal && (
                <div className="sp-modal-overlay">
                    <div className="sp-modal">
                        {/* Modal header */}
                        <div
                            className="flex items-center justify-between px-6 py-4"
                            style={{ borderBottom: '1px solid var(--border)' }}
                        >
                            <div className="flex items-center gap-2">
                                <UserPlus size={16} style={{ color: 'var(--accent)' }} />
                                <h3
                                    className="font-display font-bold"
                                    style={{ fontSize: 14, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    ADD NEW OPERATOR
                                </h3>
                            </div>
                            <button
                                onClick={() => setShowModal(false)}
                                style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
                                onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                                onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleAddUser}>
                            <div className="p-6 space-y-4">
                                {modalError && (
                                    <div className="alert-error">
                                        <AlertCircle size={14} style={{ flexShrink: 0 }} />
                                        {modalError}
                                    </div>
                                )}

                                {[
                                    { label: 'Full Name',          icon: User,  type: 'text',     val: name,     set: setName,     ph: 'John Doe' },
                                    { label: 'Email Address',      icon: Mail,  type: 'email',    val: email,    set: setEmail,    ph: 'name@gmail.com' },
                                    { label: 'Temporary Password', icon: Key,   type: 'password', val: password, set: setPassword, ph: '••••••••' },
                                ].map(({ label, icon: Icon, type, val, set, ph }) => (
                                    <div key={label}>
                                        <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                                            {label}
                                        </label>
                                        <div style={{ position: 'relative' }}>
                                            <Icon
                                                size={13}
                                                style={{
                                                    position: 'absolute', left: 10,
                                                    top: '50%', transform: 'translateY(-50%)',
                                                    color: 'var(--text-muted)',
                                                }}
                                            />
                                            <input
                                                type={type}
                                                required
                                                value={val}
                                                onChange={e => set(e.target.value)}
                                                placeholder={ph}
                                                className="sp-input"
                                                style={{ paddingLeft: 30 }}
                                            />
                                        </div>
                                    </div>
                                ))}

                                <div>
                                    <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                                        Access Role
                                    </label>
                                    <select
                                        value={role}
                                        onChange={e => setRole(e.target.value)}
                                        className="sp-input"
                                    >
                                        {ROLES.map(r => (
                                            <option key={r} value={r}>{r}</option>
                                        ))}
                                    </select>
                                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                                        An account created here is already verified, so it can sign in
                                        without an emailed code. Its role can be changed at any time
                                        from the table.
                                    </p>
                                </div>
                            </div>

                            {/* Footer */}
                            <div
                                className="flex justify-end gap-3 px-6 py-4"
                                style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-card)' }}
                            >
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="sp-btn-ghost"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="sp-btn-primary"
                                    style={{ opacity: submitting ? 0.7 : 1 }}
                                >
                                    {submitting ? (
                                        <><Loader2 size={13} className="animate-spin" /> Saving...</>
                                    ) : 'Create Operator'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
