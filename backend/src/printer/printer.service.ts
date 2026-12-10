import {ConflictException, Injectable, UnauthorizedException} from '@nestjs/common';
import {PrismaClient} from '@prisma/client';
import {createHash, randomBytes} from 'node:crypto';
import {PrismaService} from '../prisma/prisma.service';

@Injectable()
export class PrinterService {
    constructor(private readonly prisma: PrismaService) {}

    async rotate(venueId: string) {
        const token = venueId + '.' + randomBytes(32).toString('hex');
        const tokenHash = this.hash(token);
        await this.prisma.withVenueScope(venueId, tx => tx.printerAgent.upsert({
            where: {venueId}, create: {venueId, tokenHash}, update: {tokenHash},
        }));
        return {token};
    }

    async revoke(venueId: string) {
        await this.prisma.withVenueScope(venueId, tx => tx.printerAgent.deleteMany({where: {venueId}}));
    }

    async enqueue(tx: PrismaClient, venueId: string, orderId: string) {
        if (await tx.printerAgent.findUnique({where: {venueId}, select: {venueId: true}})) {
            await tx.printJob.create({data: {venueId, orderId}});
        }
    }

    async claim(token: string) {
        return this.asAgent(token, async (tx, venueId) => {
            const [job] = await tx.$queryRaw<{id: string; orderId: string}[]>`
                SELECT id, "orderId" FROM "PrintJob" WHERE "venueId" = ${venueId}::uuid AND status = 'QUEUED'
                ORDER BY "createdAt", id LIMIT 1 FOR UPDATE SKIP LOCKED`;
            if (!job) return null;
            const order = await tx.order.findFirstOrThrow({where: {venueId, id: job.orderId},
                include: {table: true, items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}}}});
            await tx.printJob.update({where: {id: job.id}, data: {status: 'CLAIMED'}});
            return {id: job.id, orderNumber: order.dailyNumber, table: order.table.label, note: order.note, items: order.items.map(line => ({
                name: line.itemName ?? line.menuItem.name, quantity: line.quantity, note: line.note, modifiers: line.modifiers.map(m => m.optionName ?? m.modifierOption?.name ?? 'Option'),
            }))};
        });
    }

    async complete(token: string, id: string, status: 'PRINTED' | 'FAILED') {
        return this.asAgent(token, async (tx, venueId) => {
            const result = await tx.printJob.updateMany({where: {id, venueId, status: {in: ['CLAIMED', status]}}, data: {status}});
            if (!result.count) throw new ConflictException('This job is no longer claimed.');
            return {status};
        });
    }

    attention(venueId: string) {
        return this.prisma.withVenueScope(venueId, tx => tx.printJob.findMany({
            where: {venueId, OR: [{status: 'FAILED'}, {status: 'CLAIMED', updatedAt: {lt: new Date(Date.now() - 60000)}}]},
            select: {id: true, status: true, order: {select: {dailyNumber: true}}}, orderBy: {createdAt: 'asc'},
        }));
    }

    async retry(venueId: string, id: string) {
        const result = await this.prisma.withVenueScope(venueId, tx => tx.printJob.updateMany({
            where: {id, venueId, status: 'FAILED'}, data: {status: 'QUEUED'},
        }));
        if (!result.count) throw new ConflictException('Only a failed print job can be retried.');
        return {queued: true};
    }

    private hash(token: string) { return createHash('sha256').update(token).digest('hex'); }

    private asAgent<T>(token: string, work: (tx: PrismaClient, venueId: string) => Promise<T>) {
        if (typeof token !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[0-9a-f]{64}$/i.test(token)) {
            throw new UnauthorizedException('Invalid printer credential.');
        }
        const venueId = token.split('.')[0];
        return this.prisma.withVenueScope(venueId, async tx => {
            const agent = await tx.printerAgent.findFirst({where: {venueId, tokenHash: this.hash(token)}});
            if (!agent) throw new UnauthorizedException('Invalid printer credential.');
            return work(tx, venueId);
        });
    }
}
