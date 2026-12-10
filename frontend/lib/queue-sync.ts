type Room = {venueId: string; station?: string};
export type OrderNotice = {venueId: string; id: string; version: number; status: string; tableId: string};
interface Connection {
    connected: boolean;
    on(event: string, listener: (...args: any[]) => void): unknown;
    off(event: string, listener: (...args: any[]) => void): unknown;
}

export function subscribeQueue(socket: Connection, room: Room, join: () => Promise<void>,
    read: () => Promise<{isSuccess: boolean}>, live: (value: boolean) => void,
    notify: (event: string, notice: OrderNotice) => void) {
    let generation = 0;
    let joined = false;
    let reading = false;
    let healthy = false;
    let dirty = false;
    const seen = new Set<string>();

    async function reconcile() {
        dirty = true;
        if (reading) return;
        reading = true;
        try {
            while (joined && dirty) {
                dirty = false;
                const current = generation;
                const snapshot = await read();
                if (generation === current && !dirty) {
                    healthy = snapshot.isSuccess;
                    live(healthy);
                }
            }
        } catch {
            live(false);
        } finally {
            reading = false;
        }
    }
    function offline() {
        generation++;
        joined = false;
        healthy = false;
        live(false);
    }
    function connect() {
        offline();
        void join().catch(offline);
    }
    function acknowledge(reply: Room) {
        if (!socket.connected || reply?.venueId !== room.venueId || (reply.station ?? '') !== (room.station ?? '')) return;
        joined = true;
        void reconcile();
    }
    function receive(event: string, notice: OrderNotice) {
        if (!joined || notice?.venueId !== room.venueId || typeof notice.id !== 'string' || !Number.isInteger(notice.version)) return;
        void reconcile();
        const key = event + ':' + notice.id + ':' + notice.version;
        if (seen.has(key)) return;
        seen.add(key);
        if (seen.size > 512) seen.delete(seen.values().next().value!);
        notify(event, notice);
    }
    const created = (notice: OrderNotice) => receive('order_created', notice);
    const updated = (notice: OrderNotice) => receive('order_updated', notice);
    const listeners: Array<[string, (...args: any[]) => void]> = [
        ['connect', connect], ['disconnect', offline], ['connect_error', offline], ['joined_venue', acknowledge],
        ['join_venue_error', offline], ['order_created', created], ['order_updated', updated],
    ];
    for (const [event, handler] of listeners) socket.on(event, handler);
    if (socket.connected) connect();
    const retry = setInterval(() => { if (joined && !healthy && !reading) void reconcile(); }, 10000);
    return () => {
        clearInterval(retry);
        offline();
        for (const [event, handler] of listeners) socket.off(event, handler);
    };
}
