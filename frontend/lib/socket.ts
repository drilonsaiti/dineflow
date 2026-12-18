import {io, Socket} from 'socket.io-client';
import {getAccessToken} from './supabase';

let socket: Socket | null = null;
let joinAttempt = 0;
let activeConsumers = 0; // how many mounted components currently want this socket alive
let roomJoined = false;

export function getSocket(): Socket {
    if (!socket) {
        socket = io(process.env.NEXT_PUBLIC_SOCKET_URL!, {
            autoConnect: false,
        });
        socket.on('joined_venue', () => { roomJoined = true; });
        socket.on('join_venue_error', () => { roomJoined = false; });
        socket.on('disconnect', () => { roomJoined = false; });
    }
    return socket;
}

/** True while this browser is connected and receiving venue events. Polling
 * hooks use it to slow down when pushes are arriving and speed up when not. */
export function isVenueRoomLive(): boolean {
    return roomJoined && Boolean(socket?.connected);
}

/** Joins (or re-joins) a venue's real-time room with a fresh token — call
 * this both on initial connect and on every reconnect, since a stale
 * membership check should never be trusted after a dropped connection. */
export async function joinVenueRoom(venueId: string, station?: string) {
    const attempt = ++joinAttempt;
    const token = await getAccessToken();
    if (!token || attempt !== joinAttempt || !getSocket().connected) return;
    getSocket().emit('join_venue', {token, venueId, station});
}

/**
 * Reference-counted connect/disconnect: multiple components on the same
 * page (dashboard + TableRequestsPanel, for instance) can each "want" the
 * socket without fighting over who connects/disconnects it. Call
 * acquireSocket() in a useEffect on mount, and the returned release()
 * function in that effect's cleanup — the underlying connection only
 * actually disconnects once the last consumer releases it, and only ever
 * connects once regardless of how many consumers are mounted.
 */
export function acquireSocket(): { socket: Socket; release: () => void } {
    const s = getSocket();
    activeConsumers += 1;
    if (!s.connected) s.connect();

    let released = false;
    return {
        socket: s,
        release: () => {
            if (released) return; // guards against a double-invoked cleanup (React StrictMode double-mount in dev)
            released = true;
            activeConsumers = Math.max(0, activeConsumers - 1);
            if (activeConsumers === 0) {
                s.disconnect();
            }
        },
    };
}