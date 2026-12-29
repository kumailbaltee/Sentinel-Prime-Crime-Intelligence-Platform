import React, { useCallback, useEffect, useRef, useState } from 'react';
import operationsService from '../../services/operationsService';
import { useSocket } from '../../hooks/useSocket';
import { Lock, Send, Loader2, Radio, AlertTriangle, ShieldCheck } from 'lucide-react';

const PRIORITY_STYLES = {
    normal:   { cls: 'badge-neutral', label: 'Normal' },
    urgent:   { cls: 'badge-medium', label: 'Urgent' },
    critical: { cls: 'badge-critical', label: 'Critical' }
};

/**
 * Module 8 — encrypted field radio.
 *
 * Message bodies are sealed with AES-256-CBC on the server before they are
 * written to the database; the clear text never touches disk. This panel
 * shows the decrypted channel for the deployed officers of a mission.
 */
export default function FieldRadio({ missionId, officers = [] }) {
    const [messages, setMessages] = useState([]);
    const [body, setBody] = useState('');
    const [priority, setPriority] = useState('normal');
    const [recipientId, setRecipientId] = useState('');
    const [loading, setLoading] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const listRef = useRef(null);

    const load = useCallback(async () => {
        if (!missionId) return;
        setLoading(true);
        try {
            const res = await operationsService.getMessages(missionId);
            setMessages(res.data || []);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not open the encrypted channel.');
        } finally {
            setLoading(false);
        }
    }, [missionId]);

    useEffect(() => { load(); }, [load]);

    // Live traffic: the radio joins the mission's own room on its socket, so
    // the channel refreshes whenever any unit transmits — even if the page
    // above never joined. The server checks mission membership before it
    // admits the socket to the room and answers through the ack callback.
    const lastMessageRef = useRef(null);
    const socket = useSocket({
        field_message: (msg) => {
            if (!msg || String(msg.mission_id) !== String(missionId)) return;
            if (msg.id === lastMessageRef.current) return;
            lastMessageRef.current = msg.id;
            load();
        }
    }, { joinCommand: false });

    useEffect(() => {
        if (!socket || !missionId) return undefined;
        socket.emit('join:mission', missionId, (ack) => {
            if (ack && ack.ok === false) {
                setError(ack.error || 'This channel is closed — you are not part of the mission.');
            }
        });
        return () => socket.emit('leave:mission', missionId);
    }, [socket, missionId]);

    useEffect(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    }, [messages]);

    const send = async (e) => {
        e.preventDefault();
        if (!body.trim()) return;
        setSending(true);
        setError('');
        try {
            await operationsService.sendMessage({
                mission_id: missionId,
                body: body.trim(),
                priority,
                recipient_id: recipientId || undefined,
                channel: 'mission'
            });
            setBody('');
            await load();
        } catch (err) {
            setError(err.response?.data?.error || 'Message could not be sent.');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="sp-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="flex items-center gap-2 mb-3">
                <Radio size={14} style={{ color: 'var(--accent)' }} />
                <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Encrypted Field Radio
                </h3>
                <span className="ml-auto flex items-center gap-1" style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--success)' }}>
                    <ShieldCheck size={11} /> AES-256
                </span>
            </div>

            {error && (
                <div className="alert-error mb-2" style={{ padding: '8px 10px', fontSize: 12 }}>
                    <AlertTriangle size={13} />
                    <span>{error}</span>
                </div>
            )}

            {/* Channel */}
            <div
                ref={listRef}
                className="custom-scrollbar"
                style={{
                    flex: 1, minHeight: 180, maxHeight: 260, overflowY: 'auto',
                    background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                    borderRadius: 8, padding: 10, marginBottom: 10
                }}
            >
                {loading ? (
                    <div className="flex items-center justify-center py-10" style={{ color: 'var(--text-muted)' }}>
                        <Loader2 size={18} className="animate-spin" />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2" style={{ color: 'var(--text-muted)' }}>
                        <Lock size={20} />
                        <p style={{ fontSize: 11, textAlign: 'center' }}>
                            No traffic on this channel yet.<br />Messages are encrypted before storage.
                        </p>
                    </div>
                ) : (
                    messages.map(m => {
                        const pr = PRIORITY_STYLES[m.priority] || PRIORITY_STYLES.normal;
                        return (
                            <div key={m.id} style={{ marginBottom: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>
                                        {m.sender_name}
                                    </span>
                                    <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>{m.sender_role}</span>
                                    {m.priority !== 'normal' && (
                                        <span className={pr.cls} style={{ fontSize: 9, fontWeight: 700, padding: '0 6px', borderRadius: 3 }}>
                                            {pr.label}
                                        </span>
                                    )}
                                    <span style={{ marginLeft: 'auto', fontSize: 9, color: 'var(--text-muted)' }}>
                                        {new Date(m.sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                                <div style={{
                                    fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45,
                                    background: 'var(--bg-card)', border: '1px solid var(--border)',
                                    borderRadius: 6, padding: '6px 9px'
                                }}>
                                    {m.body}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Composer */}
            <form onSubmit={send}>
                <div className="flex gap-2 mb-2">
                    <select
                        className="sp-input"
                        style={{ width: 'auto', flex: '0 0 auto', fontSize: 11, padding: '6px 8px' }}
                        value={priority}
                        onChange={e => setPriority(e.target.value)}
                    >
                        <option value="normal">Normal</option>
                        <option value="urgent">Urgent</option>
                        <option value="critical">Critical</option>
                    </select>
                    <select
                        className="sp-input"
                        style={{ width: 'auto', flex: '0 0 auto', fontSize: 11, padding: '6px 8px' }}
                        value={recipientId}
                        onChange={e => setRecipientId(e.target.value)}
                    >
                        <option value="">All units</option>
                        {officers.map(o => (
                            <option key={o.id} value={o.id}>{o.officer_name || o.name}</option>
                        ))}
                    </select>
                </div>

                <textarea
                    className="sp-input"
                    style={{ minHeight: 60, fontSize: 12, marginBottom: 8 }}
                    value={body}
                    onChange={e => setBody(e.target.value)}
                    placeholder="Encrypted radio traffic…"
                    maxLength={4000}
                />

                <button type="submit" disabled={sending || !body.trim()} className="sp-btn-primary w-full" style={{ padding: '7px 14px' }}>
                    {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Transmit (encrypted)
                </button>
            </form>
        </div>
    );
}
