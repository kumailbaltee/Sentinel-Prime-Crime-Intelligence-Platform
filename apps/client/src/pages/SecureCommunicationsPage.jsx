import React, { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import communicationService from '../services/communicationService';
import { useSocket } from '../hooks/useSocket';
import { useAccess } from '../components/auth/RoleRoute';
import { useAuth } from '../context/AuthContext';
import {
    MessagesSquare, Plus, RefreshCw, Loader2, AlertTriangle, CheckCircle2,
    Send, Paperclip, Radio, ShieldCheck, XCircle, Download,
    BadgeCheck, Search, UserPlus, Megaphone
} from 'lucide-react';

/**
 * Module 10 — Secure Inter-Agency Communication
 *
 * A channel is the unit of authorisation: the server only returns threads the
 * signed-in user is a member of, and the socket refuses `join:channel`
 * without a membership row. Bodies arrive already decrypted by the server —
 * the client never sees the key.
 */

const PRIORITY_STYLES = {
    routine: 'badge-neutral',
    priority: 'badge-medium',
    critical: 'badge-critical'
};

const STATUS_LABEL = {
    sent: 'Sent',
    delivered: 'Delivered',
    read: 'Read'
};

export default function SecureCommunicationsPage() {
    const { user } = useAuth();
    const { can } = useAccess();
    const canManage = can('comm.manage');
    const canBroadcast = can('comm.broadcast');

    const [channels, setChannels] = useState([]);
    const [options, setOptions] = useState({ members: [], priorities: [], classifications: [] });
    const [activeId, setActiveId] = useState(null);
    const [thread, setThread] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingThread, setLoadingThread] = useState(false);
    const [toast, setToast] = useState(null);
    const [search, setSearch] = useState('');
    const [composer, setComposer] = useState({ text: '', priority: 'routine' });
    const [file, setFile] = useState(null);
    const [sending, setSending] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [broadcastOpen, setBroadcastOpen] = useState(false);
    const fileInputRef = useRef(null);
    const bottomRef = useRef(null);

    const showToast = (type, text) => {
        setToast({ type, text });
        window.setTimeout(() => setToast(null), 5000);
    };

    const loadChannels = useCallback(async () => {
        try {
            const res = await communicationService.channels();
            setChannels(res.channels || []);
        } catch (err) {
            console.error(err);
            showToast('error', 'Could not load your channels.');
        } finally {
            setLoading(false);
        }
    }, []);

    const loadThread = useCallback(async (id) => {
        if (!id) return;
        setLoadingThread(true);
        try {
            const [detail, page] = await Promise.all([
                communicationService.channel(id),
                communicationService.messages(id, { limit: 100 })
            ]);
            setThread(detail);
            setMessages(page.messages || []);
            await communicationService.markRead(id).catch(() => {});
        } catch (err) {
            console.error(err);
            showToast('error', err.response?.data?.error || 'Could not open this channel.');
            setActiveId(null);
            setThread(null);
            setMessages([]);
        } finally {
            setLoadingThread(false);
        }
    }, []);

    useEffect(() => { loadChannels(); }, [loadChannels]);

    useEffect(() => {
        if (canManage) {
            communicationService.options()
                .then(setOptions)
                .catch(() => setOptions({ members: [], priorities: [], classifications: [] }));
        }
    }, [canManage]);

    // Open a thread and sit in its socket room so live traffic arrives.
    useEffect(() => {
        if (!activeId) return undefined;
        loadThread(activeId);
        return () => {};
    }, [activeId, loadThread]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ block: 'end' });
    }, [messages.length, activeId]);

    // ── Real time ────────────────────────────────────────────────────────────
    const socket = useSocket({
        comm_message: (payload) => {
            if (!payload || !payload.channel_id) return;
            if (Number(payload.channel_id) === Number(activeId) && payload.body) {
                setMessages((prev) => (prev.some((m) => m.id === payload.id) ? prev : [...prev, payload]));
                communicationService.markRead(payload.channel_id).catch(() => {});
            }
            loadChannels();
        },
        comm_receipt: (payload) => {
            if (!payload || Number(payload.channel_id) !== Number(activeId)) return;
            loadThread(activeId);
        },
        comm_broadcast: () => {
            loadChannels();
            showToast('info', 'An emergency broadcast was sent to every open channel.');
        },
        comm_channel: () => loadChannels()
    });

    // Sit in the thread's socket room while it is open. The server checks
    // `comm_channel_members` before it lets the socket in.
    useEffect(() => {
        if (!socket || !activeId) return undefined;
        socket.emit('join:channel', activeId, (reply) => {
            if (reply && reply.ok === false) console.warn('join:channel:', reply.error);
        });
        return () => socket.emit('leave:channel', activeId);
    }, [socket, activeId]);

    const openChannel = (id) => setActiveId(id);

    const send = async (e) => {
        e.preventDefault();
        const text = composer.text.trim();
        if (!text && !file) return;
        if (!activeId) return;
        setSending(true);
        try {
            const res = await communicationService.send(activeId, {
                text,
                priority: composer.priority,
                file
            });
            if (res.message) {
                setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
            }
            setComposer((c) => ({ ...c, text: '' }));
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            loadChannels();
        } catch (err) {
            showToast('error', err.response?.data?.error || 'Could not send the message.');
        } finally {
            setSending(false);
        }
    };

    const downloadAttachment = async (attachment) => {
        try {
            await communicationService.download(attachment.id, attachment.file_name);
            showToast('success', `${attachment.file_name} downloaded.`);
        } catch (err) {
            showToast('error', err.response?.data?.error || 'Could not download the attachment.');
        }
    };

    const verifyAttachment = async (attachment) => {
        try {
            const res = await communicationService.verify(attachment.id);
            if (res.match) {
                showToast('success', `SHA-256 verified — ${attachment.file_name} arrived intact.`);
            } else {
                showToast('error', `Hash mismatch for ${attachment.file_name}. Do not trust this copy.`);
            }
        } catch (err) {
            showToast('error', err.response?.data?.error || 'Could not verify the attachment.');
        }
    };

    const visibleChannels = channels.filter((c) => {
        if (!search.trim()) return true;
        const needle = search.toLowerCase();
        return (c.name || '').toLowerCase().includes(needle)
            || (c.channel_code || '').toLowerCase().includes(needle);
    });

    const totalUnread = channels.reduce((sum, c) => sum + (c.unread_count || 0), 0);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-hidden" style={{ padding: 24 }}>
                    <div className="flex items-start justify-between mb-4">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <MessagesSquare size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    SECURE INTER-AGENCY MESSAGING
                                </h1>
                                {totalUnread > 0 && (
                                    <span className="badge-accent" style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                        {totalUnread} unread
                                    </span>
                                )}
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                End-to-end AES-256 encrypted channels — membership decides who may read, the role matrix decides who may open one
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={loadChannels} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                            {canBroadcast && (
                                <button onClick={() => setBroadcastOpen(true)} className="sp-btn-danger">
                                    <Megaphone size={14} /> Emergency Broadcast
                                </button>
                            )}
                            {canManage && (
                                <button onClick={() => setCreateOpen(true)} className="sp-btn-primary">
                                    <Plus size={14} /> New Channel
                                </button>
                            )}
                        </div>
                    </div>

                    {toast && (
                        <div className={`alert-${toast.type === 'error' ? 'error' : 'success'} mb-3`}>
                            {toast.type === 'error' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                            <span>{toast.text}</span>
                        </div>
                    )}

                    <div className="flex gap-4" style={{ height: 'calc(100% - 96px)' }}>
                        {/* ── Channel list ─────────────────────────────────── */}
                        <div className="sp-card flex flex-col" style={{ width: 300, flexShrink: 0, overflow: 'hidden' }}>
                            <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
                                <div style={{ position: 'relative' }}>
                                    <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
                                    <input className="sp-input" style={{ paddingLeft: 32 }} placeholder="Search channels..."
                                        value={search} onChange={(e) => setSearch(e.target.value)} />
                                </div>
                            </div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar">
                                {loading ? (
                                    <div className="flex items-center justify-center py-10" style={{ color: 'var(--text-muted)' }}>
                                        <Loader2 size={20} className="animate-spin" />
                                    </div>
                                ) : visibleChannels.length === 0 ? (
                                    <div className="sp-empty" style={{ margin: 12 }}>
                                        <MessagesSquare size={24} />
                                        <p>{search ? 'No channel matches that search.' : 'You are not a member of any channel yet.'}</p>
                                        {canManage && !search && <p style={{ fontSize: 11 }}>Open a channel to start a secure conversation.</p>}
                                    </div>
                                ) : visibleChannels.map((c) => {
                                    const active = Number(c.id) === Number(activeId);
                                    return (
                                        <button
                                            key={c.id}
                                            onClick={() => openChannel(c.id)}
                                            className="w-full text-left"
                                            style={{
                                                padding: '11px 14px',
                                                borderBottom: '1px solid var(--border)',
                                                background: active ? 'var(--accent-soft)' : 'transparent',
                                                cursor: 'pointer',
                                                border: 'none',
                                                borderLeft: active ? '3px solid var(--accent)' : '3px solid transparent'
                                            }}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {c.name}
                                                </span>
                                                {c.unread_count > 0 && (
                                                    <span className="badge-accent" style={{ fontSize: 10, fontWeight: 700, padding: '0 6px', borderRadius: 9 }}>
                                                        {c.unread_count}
                                                    </span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3, display: 'flex', gap: 6, alignItems: 'center' }}>
                                                <span style={{ fontFamily: 'monospace' }}>{c.channel_code}</span>
                                                <span>·</span>
                                                <span>{c.channel_type.replace('_', ' ')}</span>
                                                <span>·</span>
                                                <span>{c.member_count} members</span>
                                            </div>
                                            {c.last_message_preview && (
                                                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {c.last_message_preview}
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* ── Thread ───────────────────────────────────────── */}
                        <div className="sp-card flex flex-col flex-1 min-w-0" style={{ overflow: 'hidden' }}>
                            {!activeId ? (
                                <div className="sp-empty flex-1 flex items-center justify-center">
                                    <ShieldCheck size={28} />
                                    <p>Select a channel to read an encrypted conversation.</p>
                                    <p style={{ fontSize: 11 }}>Message bodies are sealed with AES-256-CBC before they are stored.</p>
                                </div>
                            ) : loadingThread ? (
                                <div className="flex-1 flex items-center justify-center" style={{ color: 'var(--text-muted)' }}>
                                    <Loader2 size={22} className="animate-spin" />
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-center justify-between gap-3" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{thread?.channel?.name}</span>
                                                <span className="badge-neutral" style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                                    {thread?.channel?.sensitivity}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                                                {thread?.channel?.channel_code} · {thread?.members?.length || 0} members
                                                {thread?.channel?.description ? ` · ${thread.channel.description}` : ''}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {(thread?.members || []).slice(0, 6).map((m) => (
                                                <span key={m.user_id} title={`${m.user_name} (${m.user_role})${m.agency ? ` — ${m.agency}` : ''}`}
                                                    style={{
                                                        width: 24, height: 24, borderRadius: '50%', background: 'var(--accent-soft)',
                                                        border: '1px solid var(--accent-border)', color: 'var(--accent)',
                                                        fontSize: 10, fontWeight: 700, display: 'inline-flex',
                                                        alignItems: 'center', justifyContent: 'center'
                                                    }}>
                                                    {(m.user_name || '?').charAt(0).toUpperCase()}
                                                </span>
                                            ))}
                                            {(thread?.members || []).length > 6 && (
                                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                                    +{(thread.members.length - 6)}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: 16 }}>
                                        {messages.length === 0 ? (
                                            <div className="sp-empty">
                                                <MessagesSquare size={24} />
                                                <p>No messages in this channel yet.</p>
                                            </div>
                                        ) : messages.map((m) => {
                                            const mine = Number(m.sender_id) === Number(user?.id);
                                            return (
                                                <div key={m.id} className="flex mb-3" style={{ justifyContent: mine ? 'flex-end' : 'flex-start' }}>
                                                    <div
                                                        className="sp-card"
                                                        style={{
                                                            padding: '9px 12px',
                                                            maxWidth: '78%',
                                                            borderColor: m.priority === 'critical' ? 'var(--danger)' : undefined,
                                                            background: mine ? 'var(--accent-soft)' : 'var(--bg-elevated)'
                                                        }}
                                                    >
                                                        <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 3 }}>
                                                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>
                                                                {mine ? 'You' : (m.sender_name || 'Removed account')}
                                                            </span>
                                                            {m.sender_role && (
                                                                <span style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                                                    {m.sender_role}
                                                                </span>
                                                            )}
                                                            <span className={PRIORITY_STYLES[m.priority] || 'badge-neutral'} style={{ fontSize: 9, fontWeight: 700, padding: '0 6px', borderRadius: 4 }}>
                                                                {m.priority}
                                                            </span>
                                                            {m.is_broadcast && (
                                                                <span className="badge-critical" style={{ fontSize: 9, fontWeight: 700, padding: '0 6px', borderRadius: 4 }}>
                                                                    BROADCAST
                                                                </span>
                                                            )}
                                                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                                                {m.created_at ? new Date(m.created_at).toLocaleString() : ''}
                                                            </span>
                                                        </div>

                                                        {m.body && (
                                                            <div style={{ fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                                                {m.body}
                                                            </div>
                                                        )}

                                                        {m.attachment && (
                                                            <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: 8, padding: '7px 9px', background: 'var(--bg-primary)', border: '1px solid var(--border)', borderRadius: 6 }}>
                                                                <Paperclip size={13} style={{ color: 'var(--accent)' }} />
                                                                <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 600 }}>{m.attachment.file_name}</span>
                                                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                                                    {(m.attachment.file_size / 1024).toFixed(1)} KB · {m.attachment.classification}
                                                                </span>
                                                                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                                                    sha256:{String(m.attachment.file_hash || '').slice(0, 12)}…
                                                                </span>
                                                                <span className="flex gap-1" style={{ marginLeft: 'auto' }}>
                                                                    <button className="sp-btn-ghost" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => downloadAttachment(m.attachment)}>
                                                                        <Download size={12} /> Download
                                                                    </button>
                                                                    <button className="sp-btn-ghost" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => verifyAttachment(m.attachment)}>
                                                                        <BadgeCheck size={12} /> Verify
                                                                    </button>
                                                                </span>
                                                            </div>
                                                        )}

                                                        <div className="flex items-center gap-2" style={{ marginTop: 6, justifyContent: 'flex-end' }}>
                                                            {mine ? (
                                                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                                                    {m.receipts?.recipient_count
                                                                        ? `${m.receipts.delivered_count}/${m.receipts.recipient_count} delivered · ${m.receipts.read_count}/${m.receipts.recipient_count} read`
                                                                        : 'No other recipients'}
                                                                </span>
                                                            ) : (
                                                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                                                    {STATUS_LABEL[m.status] || m.status}
                                                                    {m.receipts?.read_at ? ` · you read it ${new Date(m.receipts.read_at).toLocaleTimeString()}` : ''}
                                                                </span>
                                                            )}
                                                            {mine && <CheckCircle2 size={12} style={{ color: m.status === 'read' ? 'var(--success)' : 'var(--text-muted)' }} />}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        <div ref={bottomRef} />
                                    </div>

                                    <form onSubmit={send} style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
                                        {file && (
                                            <div className="flex items-center gap-2 mb-2" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                                <Paperclip size={12} />
                                                <span>{file.name}</span>
                                                <button type="button" onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                                                    style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}>
                                                    <XCircle size={13} />
                                                </button>
                                            </div>
                                        )}
                                        <div className="flex items-center gap-2">
                                            <textarea
                                                className="sp-input"
                                                style={{ flex: 1, minHeight: 42, resize: 'none' }}
                                                placeholder="Write an encrypted message…"
                                                value={composer.text}
                                                onChange={(e) => setComposer((c) => ({ ...c, text: e.target.value }))}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        send(e);
                                                    }
                                                }}
                                            />
                                            <select className="sp-input" style={{ width: 110 }}
                                                value={composer.priority}
                                                onChange={(e) => setComposer((c) => ({ ...c, priority: e.target.value }))}>
                                                <option value="routine">Routine</option>
                                                <option value="priority">Priority</option>
                                                <option value="critical">Critical</option>
                                            </select>
                                            <input ref={fileInputRef} type="file" style={{ display: 'none' }}
                                                onChange={(e) => setFile(e.target.files?.[0] || null)} />
                                            <button type="button" className="sp-btn-ghost" title="Attach a file"
                                                onClick={() => fileInputRef.current?.click()}>
                                                <Paperclip size={14} />
                                            </button>
                                            <button type="submit" className="sp-btn-primary" disabled={sending || (!composer.text.trim() && !file)}>
                                                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send
                                            </button>
                                        </div>
                                        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                                            Sealed with AES-256-CBC before storage · attachments are SHA-256 hashed on upload and verifiable on receipt
                                        </p>
                                    </form>
                                </>
                            )}
                        </div>
                    </div>
                </main>
            </div>

            {createOpen && (
                <NewChannelModal
                    options={options}
                    onClose={() => setCreateOpen(false)}
                    onDone={(msg) => { setCreateOpen(false); showToast('success', msg); loadChannels(); }}
                />
            )}
            {broadcastOpen && (
                <BroadcastModal
                    onClose={() => setBroadcastOpen(false)}
                    onDone={(msg) => { setBroadcastOpen(false); showToast('success', msg); loadChannels(); }}
                />
            )}
        </div>
    );
}

function NewChannelModal({ options, onClose, onDone }) {
    const [form, setForm] = useState({
        name: '', channel_type: 'group', sensitivity: 'sensitive',
        description: '', member_ids: []
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (form.name.trim().length < 2) return setError('A channel name of at least 2 characters is required.');
        if (form.channel_type === 'direct' && form.member_ids.length !== 1) {
            return setError('A direct channel needs exactly one other member.');
        }
        setBusy(true);
        setError('');
        try {
            const res = await communicationService.createChannel({ ...form, member_ids: form.member_ids });
            onDone(`${res.channel.channel_code} opened with ${res.invited} invitee(s).`);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not create the channel.');
        } finally {
            setBusy(false);
        }
    };

    const toggle = (id) => setForm((f) => ({
        ...f,
        member_ids: f.member_ids.includes(id)
            ? f.member_ids.filter((x) => x !== id)
            : (f.channel_type === 'direct' ? [id] : [...f.member_ids, id])
    }));

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={(e) => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Open a Secure Channel</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            Only the members you pick will ever receive the thread — over the API and over the live channel.
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Channel name *</label>
                        <input className="sp-input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                            placeholder="e.g. Lahore Counter-Terrorism Desk" />

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Type</label>
                                <select className="sp-input" value={form.channel_type}
                                    onChange={(e) => setForm((f) => ({ ...f, channel_type: e.target.value, member_ids: [] }))}>
                                    <option value="group">Group</option>
                                    <option value="inter_agency">Inter-agency</option>
                                    <option value="direct">Direct (1 other member)</option>
                                </select>
                            </div>
                            <div>
                                <label className="sp-label">Sensitivity</label>
                                <select className="sp-input" value={form.sensitivity}
                                    onChange={(e) => setForm((f) => ({ ...f, sensitivity: e.target.value }))}>
                                    <option value="routine">Routine</option>
                                    <option value="sensitive">Sensitive</option>
                                    <option value="classified">Classified</option>
                                </select>
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Description</label>
                        <input className="sp-input" value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="What this channel is for" />

                        <label className="sp-label" style={{ marginTop: 14 }}>
                            Members {form.channel_type === 'direct' ? '(exactly one)' : ''}
                        </label>
                        <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 8 }}>
                            {options.members?.length ? options.members.map((m) => (
                                <label key={m.id} className="flex items-center gap-2" style={{ padding: '5px 4px', fontSize: 12, color: 'var(--text-primary)', cursor: 'pointer' }}>
                                    <input type="checkbox"
                                        checked={form.member_ids.includes(m.id)}
                                        onChange={() => toggle(m.id)} />
                                    <span style={{ fontWeight: 600 }}>{m.name}</span>
                                    <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{m.role}</span>
                                </label>
                            )) : (
                                <p style={{ fontSize: 11, color: 'var(--text-muted)', padding: 6 }}>
                                    No other active users are available to invite.
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Open Channel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function BroadcastModal({ onClose, onDone }) {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (text.trim().length < 5) return setError('A broadcast needs at least 5 characters.');
        setBusy(true);
        setError('');
        try {
            const res = await communicationService.broadcast({ text: text.trim() });
            onDone(`Broadcast delivered to ${res.channels} channel(s).`);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not send the broadcast.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={(e) => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--danger)' }}>Emergency Broadcast</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            Pushes one critical-priority message into every open channel at once.
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}
                        <label className="sp-label">Message *</label>
                        <textarea className="sp-input" style={{ minHeight: 110 }} value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder="e.g. All units stand by — checkpoint on GT Road closed until further notice." />
                        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 8 }}>
                            <Radio size={11} style={{ verticalAlign: -2 }} /> Every recipient receives it encrypted, with a delivery receipt.
                        </p>
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-danger" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <Megaphone size={14} />} Broadcast
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
