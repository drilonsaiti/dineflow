import {
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import {Server, Socket} from 'socket.io';
import {Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {PrismaService} from '../prisma/prisma.service';
import {verifySupabaseJwt} from '../auth/verify-supabase-jwt';
import {requiredAppUrl} from '../common/app-urls';

/**
 * Real-time feed for staff dashboards (section 10/11). Rooms:
 *   venue:{venueId}              — all staff for that venue
 *   station:{venueId}:{station}  — narrower feed for kitchen/bar views
 *
 * The customer's own order-tracking screen deliberately does NOT connect
 * here — it polls a lightweight REST endpoint instead (ARCHITECTURE.md /
 * section 11: one order, tracked briefly, doesn't need a persistent
 * connection; staff dashboards are where "must never miss an update"
 * actually matters).
 *
 * Auth: the client sends its Supabase JWT in the `join_venue` payload (not
 * the socket handshake `auth`, so re-joining a different venue mid-session
 * re-checks membership every time rather than trusting a connection-time
 * grant). The token is verified the same way SupabaseJwtStrategy verifies
 * REST requests (against Supabase's JWKS), and venue membership is checked
 * before the socket is allowed into any room — this gets the same tenant
 * isolation guarantee as the REST API rather than trusting a
 * client-supplied venueId.
 */
@WebSocketGateway({
    cors: {origin: requiredAppUrl('FRONTEND_URL')},
})
export class OrdersGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer() server!: Server;
    private readonly logger = new Logger(OrdersGateway.name);

    constructor(
        private readonly config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
    }

    handleConnection(client: Socket) {
        this.logger.log(`client connected: ${client.id}`);
    }

    handleDisconnect(client: Socket) {
        this.logger.log(`client disconnected: ${client.id}`);
    }

    @SubscribeMessage('join_venue')
    async handleJoinVenue(
        client: Socket,
        payload: { token: string; venueId: string; station?: string },
    ) {
        const attempt = Symbol();
        client.data.joinAttempt = attempt;
        client.data.membership = undefined;
        try {
            if (!payload || typeof payload.token !== 'string' || typeof payload.venueId !== 'string' ||
                (payload.station != null && typeof payload.station !== 'string')) throw new Error('Invalid room');
            const decoded = await verifySupabaseJwt(payload.token, this.config.getOrThrow('SUPABASE_URL'));

            const membership = await this.prisma.venueMembership.findUnique({
                where: {userId_venueId: {userId: decoded.sub, venueId: payload.venueId}},
            });

            if (client.data.joinAttempt !== attempt) return;
            if (!membership) {
                client.emit('join_venue_error', {message: 'Not a member of this venue'});
                return;
            }

            // Leave any previously-joined venue rooms on this socket before
            // joining a new one, so a dashboard switching venues doesn't keep
            // receiving another tenant's events.
            for (const room of client.rooms) {
                if (room.startsWith('venue:') || room.startsWith('station:')) client.leave(room);
            }

            client.data.membership = {userId: decoded.sub, venueId: payload.venueId, exp: decoded.exp};
            client.join(`venue:${payload.venueId}`);
            if (payload.station) {
                client.join(`station:${payload.venueId}:${payload.station}`);
            }
            client.emit('joined_venue', {venueId: payload.venueId, station: payload.station});
        } catch {
            client.emit('join_venue_error', {message: 'Invalid or expired session'});
        }
    }

    private async publish(venueId: string, event: string, payload: unknown) {
        const members = await this.prisma.venueMembership.findMany({where: {venueId}, select: {userId: true}});
        const allowed = new Set(members.map(member => member.userId));
        for (const id of this.server.sockets.adapter.rooms.get('venue:' + venueId) ?? []) {
            const socket = this.server.sockets.sockets.get(id);
            const membership = socket?.data.membership;
            if (!socket || membership?.venueId !== venueId) continue;
            if (membership.exp <= Date.now() / 1000 || !allowed.has(membership.userId)) {
                socket.leave('venue:' + venueId);
                socket.data.membership = undefined;
                socket.emit('join_venue_error', {message: 'Membership expired'});
            } else socket.emit(event, payload);
        }
    }

    /** Called by OrdersService on every creation and every status transition. */
    emitOrderEvent(venueId: string, event: 'order_created' | 'order_updated', data: {id: string; version: number; tableId: string; status: string}) {
        void this.publish(venueId, event, {venueId, id: data.id, version: data.version, tableId: data.tableId, status: data.status}).catch(() => this.logger.warn('Order notification unavailable'));
    }

    emitTableRequestEvent(
        venueId: string,
        event: 'table_request_created' | 'table_request_updated',
        data: unknown,
    ) {
        void this.publish(venueId, event, {venueId}).catch(() => this.logger.warn('Request notification unavailable'));
    }
}