type Room = {venueId: string; station?: string};
export type OrderNotice = {venueId: string; id: string; version: number; status: string; tableId: string};
const statuses = new Set(['RECEIVED','VIEWED','PREPARING','READY','SERVED','CANCELLED']);

function isOrderNotice(value: unknown): value is OrderNotice {
    if (!value || typeof value !== 'object') return false;
    const notice = value as Partial<OrderNotice>;
    return typeof notice.venueId === 'string' && typeof notice.id === 'string' && notice.id.length > 0
        && typeof notice.tableId === 'string' && notice.tableId.length > 0
        && typeof notice.status === 'string' && statuses.has(notice.status)
        && typeof notice.version === 'number' && Number.isSafeInteger(notice.version) && notice.version >= 0;
}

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
    function receive(event: string, notice: unknown) {
        if (!joined || !isOrderNotice(notice) || notice.venueId !== room.venueId) return;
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
