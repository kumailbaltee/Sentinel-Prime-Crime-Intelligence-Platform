import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

/**
 * Subscribe to the real-time channel.
 *
 * Connects an authenticated Socket.io client, registers the given event
 * handlers (always the latest ones, so a stale closure never swallows an
 * update) and — by default — joins the `command` room, which is where the
 * server broadcasts live operations, GPS and vault events. A component that
 * watches a single mission joins `ops:<id>` itself with the socket this hook
 * returns:
 *
 *   const socket = useSocket({ ops_event: handle });
 *   useEffect(() => {
 *       if (!socket || !missionId) return;
 *       socket.emit('join:mission', missionId);
 *       return () => socket.emit('leave:mission', missionId);
 *   }, [socket, missionId]);
 */
export const useSocket = (eventHandlers, { joinCommand = true } = {}) => {
    const [socket, setSocket] = useState(null);
    const handlersRef = useRef(eventHandlers);

    // Keep handlers ref updated to avoid stale closures
    useEffect(() => {
        handlersRef.current = eventHandlers;
    }, [eventHandlers]);

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) return undefined; // signed out — no live channel

        const url = process.env.REACT_APP_API_URL
            ? process.env.REACT_APP_API_URL.replace('/api', '')
            : 'http://localhost:5000';

        const s = io(url, {
            auth: { token }
        });

        // Register handlers using a wrapper so it always uses latest handler
        const offs = Object.keys(handlersRef.current || {}).map((eventName) => {
            const wrapper = (...args) => {
                if (handlersRef.current && handlersRef.current[eventName]) {
                    handlersRef.current[eventName](...args);
                }
            };
            s.on(eventName, wrapper);
            return () => s.off(eventName, wrapper);
        });

        if (joinCommand) {
            s.on('connect', () => s.emit('join:command'));
            if (s.connected) s.emit('join:command');
        }

        setSocket(s);

        return () => {
            offs.forEach((fn) => fn());
            s.disconnect();
            setSocket(null);
        };
        // Mount-once by design: the handlers live in a ref, so the latest
        // closure is always used without re-subscribing.
    }, []);

    return socket;
};

export default useSocket;
