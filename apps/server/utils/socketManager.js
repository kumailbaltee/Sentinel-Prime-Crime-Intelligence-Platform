const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

let io;

/**
 * Rooms used by the platform:
 *   ops:<missionId>   live telemetry + mission events for a single operation
 *   comm:<channelId>  one encrypted conversation (Module 10)
 *   command           command-centre broadcast (all privileged clients)
 *   role:<Role>       per-role fan-out, so a client only ever receives the
 *                     updates its role is authorised to see
 */
const COMMAND_ROOM = 'command';

/**
 * May this user watch a mission's live channel?
 *
 * A mission room carries the GPS positions and radio traffic of its units,
 * so an Officer may only join a mission it is actually deployed to (or one
 * it created / commands). A Commander holds operational oversight of every
 * mission. Every other role is refused.
 */
const canWatchMission = async (user, missionId) => {
    if (!user || !['Officer', 'Commander'].includes(user.role)) return false;
    if (user.role === 'Commander') return true;
    const res = await db.query(
        `SELECT 1 FROM operation_deployments WHERE mission_id = $1 AND officer_id = $2
         UNION ALL
         SELECT 1 FROM operations_missions WHERE id = $1 AND (commander_id = $2 OR created_by = $2)
         LIMIT 1`,
        [missionId, user.id]
    );
    return res.rows.length > 0;
};

module.exports = {
    COMMAND_ROOM,
    canWatchMission,

    initSocket: (server) => {
        io = new Server(server, {
            cors: {
                origin: process.env.FRONTEND_URL || 'http://localhost:3000',
                methods: ['GET', 'POST'],
                credentials: true
            },

            // The live channel carries officer GPS positions and mission
            // traffic, so a socket must present the same access token as the
            // REST API — an anonymous client is refused at the handshake.
            handshake: true
        });

        // Authenticate every connection against the session token the client
        // sends in `auth`. The socket keeps the decoded identity so every
        // later join can be checked against it.
        io.use((socket, next) => {
            const token = socket.handshake.auth && socket.handshake.auth.token;
            if (!token) {
                return next(new Error('Access denied. No token provided.'));
            }
            try {
                const secret = process.env.JWT_SECRET;
                if (!secret) {
                    return next(new Error('Server authentication is not configured.'));
                }
                socket.data.user = jwt.verify(token, secret);
                next();
            } catch (_) {
                next(new Error('Invalid token.'));
            }
        });

        io.on('connection', (socket) => {
            const user = socket.data.user || {};
            console.log('Client connected to real-time channel:', socket.id, `(${user.role || 'unknown'})`);

            // Every socket sits in its role's room, so broadcasts can be
            // scoped per role instead of going to every connected client.
            if (user.role) socket.join(`role:${user.role}`);

            // The client announces the mission it is watching. A mission room
            // carries the GPS positions of its officers, so the server checks
            // mission membership — not just the role — before admitting the
            // socket. The optional acknowledgement tells the client whether
            // the join succeeded (used on connect and after a reconnect).
            socket.on('join:mission', async (missionId, ack) => {
                const reply = typeof ack === 'function' ? ack : () => {};
                if (!missionId) return reply({ ok: false, error: 'A mission id is required.' });
                try {
                    const allowed = await canWatchMission(user, missionId);
                    if (!allowed) {
                        return reply({ ok: false, error: 'You are not authorised for this mission.' });
                    }
                    socket.join(`ops:${missionId}`);
                    console.log(`socket ${socket.id} joined ops:${missionId}`);
                    reply({ ok: true });
                } catch (err) {
                    console.error('join:mission:', err.message);
                    reply({ ok: false, error: 'Could not join the mission channel.' });
                }
            });

            socket.on('leave:mission', (missionId) => {
                if (!missionId) return;
                socket.leave(`ops:${missionId}`);
            });

            // The client announces the conversation it has open. A channel
            // room carries encrypted-but-decryptable message bodies, so the
            // server checks `comm_channel_members` — not just the role —
            // before admitting the socket.
            socket.on('join:channel', async (channelId, ack) => {
                const reply = typeof ack === 'function' ? ack : () => {};
                const id = Number(channelId);
                if (!Number.isInteger(id) || id <= 0) {
                    return reply({ ok: false, error: 'A channel id is required.' });
                }
                if (!['Officer', 'Analyst', 'Commander'].includes(user.role)) {
                    return reply({ ok: false, error: 'You are not authorised for this channel.' });
                }
                try {
                    const membership = await db.query(
                        'SELECT 1 FROM comm_channel_members WHERE channel_id = $1 AND user_id = $2',
                        [id, user.id]
                    );
                    if (!membership.rows.length) {
                        return reply({ ok: false, error: 'You are not a member of this channel.' });
                    }
                    socket.join(`comm:${id}`);
                    console.log(`socket ${socket.id} joined comm:${id}`);
                    reply({ ok: true });
                } catch (err) {
                    console.error('join:channel:', err.message);
                    reply({ ok: false, error: 'Could not join the channel.' });
                }
            });

            socket.on('leave:channel', (channelId) => {
                const id = Number(channelId);
                if (Number.isInteger(id) && id > 0) socket.leave(`comm:${id}`);
            });

            // Command-centre clients receive the high-level operational feed.
            socket.on('join:command', () => {
                if (!['Officer', 'Commander', 'Analyst'].includes(user.role)) return;
                socket.join(COMMAND_ROOM);
            });

            socket.on('disconnect', () => {
                console.log('Client disconnected:', socket.id);
            });
        });

        return io;
    },

    getIO: () => {
        if (!io) {
            throw new Error('Socket.io not initialized!');
        }
        return io;
    },

    /** Safe broadcast — never throws when sockets are not initialised. */
    emit: (event, payload, room) => {
        try {
            if (!io) return false;
            if (room) io.to(room).emit(event, payload);
            else io.emit(event, payload);
            return true;
        } catch (err) {
            console.error('Socket emit failed:', err.message);
            return false;
        }
    },

    emitToMission: (missionId, event, payload) =>
        module.exports.emit(event, payload, `ops:${missionId}`),

    /** Broadcast to the members of one communication channel. */
    emitToChannel: (channelId, event, payload) =>
        module.exports.emit(event, payload, `comm:${channelId}`),

    emitToCommand: (event, payload) =>
        module.exports.emit(event, payload, COMMAND_ROOM),

    /** Broadcast to every connected client of one role. */
    emitToRole: (role, event, payload) =>
        module.exports.emit(event, payload, `role:${role}`)
};
