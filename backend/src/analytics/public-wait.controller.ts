import {Controller, Get, Inject, NotFoundException, Param} from '@nestjs/common';
import {CACHE_MANAGER} from '@nestjs/cache-manager';
import type {Cache} from 'cache-manager';
import {Throttle} from '@nestjs/throttler';
import {Public} from '../auth/public.decorator';
import {PrismaService} from '../prisma/prisma.service';

const WINDOW_MS = 3 * 60 * 60_000;
const MAX_SAMPLES = 50;
const MIN_SAMPLES = 3;

/** Typical wait shown on the guest's order-tracking page: the average time
 * from RECEIVED to READY over the venue's most recent tickets (last 3 hours,
 * at most 50). Reflects tonight's kitchen, not a long-run average, and is
 * hidden (null) until there are a few tickets to go on. Cached per venue for
 * a minute because every guest's tracking page asks for it. */
@Controller('public/venues')
export class PublicWaitController {
    constructor(
        private readonly prisma: PrismaService,
        @Inject(CACHE_MANAGER) private readonly cache: Cache,
    ) {}

    @Throttle({default: {limit: 120, ttl: 60_000}})
    @Public()
    @Get(':venueSlug/estimated-wait')
    async estimatedWait(@Param('venueSlug') venueSlug: string): Promise<{avgMinutes: number | null}> {
        const venue = await this.prisma.venue.findUnique({where: {slug: venueSlug}, select: {id: true}});
        if (!venue) throw new NotFoundException('Venue not found');
        const key = `estimated-wait:${venue.id}`;
        const cached = await this.cache.get<{avgMinutes: number | null}>(key);
        if (cached) return cached;

        // Start from this venue's recent orders (indexed by venue and time) and
        // then read their events. Starting from the event table would scan
        // every venue's history, because it has no index on time.
        const since = new Date(Date.now() - WINDOW_MS);
        const orders = await this.prisma.withVenueScope(venue.id, tx => tx.order.findMany({
            where: {venueId: venue.id, createdAt: {gte: since}, status: {in: ['READY', 'SERVED']}},
            orderBy: {createdAt: 'desc'},
            take: MAX_SAMPLES,
            select: {statusEvents: {where: {status: {in: ['RECEIVED', 'READY']}}, select: {status: true, changedAt: true}, orderBy: {changedAt: 'asc'}}},
        }));
        const minutes = orders.flatMap(({statusEvents}) => {
            const received = statusEvents.find(event => event.status === 'RECEIVED');
            const ready = statusEvents.find(event => event.status === 'READY');
            const value = received && ready ? (ready.changedAt.getTime() - received.changedAt.getTime()) / 60_000 : -1;
            return value >= 0 ? [value] : [];
        });
        const result = {
            avgMinutes: minutes.length >= MIN_SAMPLES ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null,
        };
        await this.cache.set(key, result, 60_000);
        return result;
    }
}
