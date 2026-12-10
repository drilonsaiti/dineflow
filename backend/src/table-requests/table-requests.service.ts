import {Injectable, NotFoundException} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {PrismaService} from '../prisma/prisma.service';
import {TablesService} from '../tables/tables.service';
import {OrdersGateway} from '../orders/orders.gateway';

@Injectable()
export class TableRequestsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly tablesService: TablesService,
        private readonly gateway: OrdersGateway,
    ) {
    }

    async create(
        tableToken: string,
        type: 'CALL_WAITER' | 'REQUEST_BILL_CASH',
        sessionToken: string,
        guestCount?: number,
        tipPercent?: number,
    ) {
        const table = await this.tablesService.resolveByToken(tableToken);
        const result = await this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, sessionToken, true);
            const existing = type === 'REQUEST_BILL_CASH' ? await tx.tableRequest.findFirst({
                where: {venueId: table.venueId, sessionId: visit.id, type, status: {not: 'RESOLVED'}},
            }) : null;
            const guests = guestCount ?? existing?.guestCount;
            const tip = tipPercent ?? existing?.tipPercentAtRequest;
            let totalCentsAtRequest: number | undefined;
            let shareCents: number[] = [];
            if (type === 'REQUEST_BILL_CASH') {
                const totals = await tx.order.aggregate({
                    where: {venueId: table.venueId, sessionId: visit.id, status: {not: 'CANCELLED'}},
                    _sum: {totalCents: true},
                });
                totalCentsAtRequest = Math.round((totals._sum.totalCents ?? 0) * (100 + (tip ?? 0)) / 100);
                if (guests) {
                    const base = Math.floor(totalCentsAtRequest / guests);
                    const remainder = totalCentsAtRequest % guests;
                    shareCents = Array.from({length: guests}, (_, index) => base + Number(index < remainder));
                }
            }
            const data = {guestCount: guests, tipPercentAtRequest: tip, totalCentsAtRequest, shareCents,
                perPersonCentsAtRequest: shareCents.length && shareCents[0] === shareCents[shareCents.length - 1] ? shareCents[0] : null};
            const request = existing ? await tx.tableRequest.update({where: {id: existing.id}, data, include: {table: true}})
                : await tx.tableRequest.create({data: {...data, venueId: table.venueId, tableId: table.id, sessionId: visit.id, type}, include: {table: true}});
            return {request, existing};
        });
        this.gateway.emitTableRequestEvent(table.venueId, result.existing ? 'table_request_updated' : 'table_request_created', result.request);
        return result.request;
    }

    async getActiveForTable(tableToken: string, sessionToken: string) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async tx => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, sessionToken);
            return tx.tableRequest.findMany({where: {sessionId: visit.id, status: {not: 'RESOLVED'}}});
        });
    }

    async listActive(venueId: string) {
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.tableRequest.findMany({
                where: {venueId, status: {not: 'RESOLVED'}},
                include: {table: true},
                orderBy: {createdAt: 'asc'},
            }),
        );
    }

    async acknowledge(venueId: string, requestId: string, userId: string) {
        const updated = await this.prisma.withVenueScope(venueId, async (tx) => {
            const updated = await tx.tableRequest.update({
                where: {id: requestId, venueId, status: {not: 'RESOLVED'}},
                data: {status: 'ACKNOWLEDGED', acknowledgedAt: new Date(), acknowledgedByUserId: userId},
                include: {table: true},
            });
            return updated;
        }).catch(error => {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new NotFoundException('Active table request not found.');
            }
            throw error;
        });
        this.gateway.emitTableRequestEvent(venueId, 'table_request_updated', updated);
        return updated;
    }

    async resolve(venueId: string, requestId: string) {
        const updated = await this.prisma.withVenueScope(venueId, async (tx) => {
            await tx.$queryRaw`SELECT t.id FROM "Table" t JOIN "TableRequest" r ON r."tableId" = t.id
                WHERE r.id = ${requestId}::uuid AND r."venueId" = ${venueId}::uuid AND t."venueId" = r."venueId" FOR UPDATE OF t`;
            const updated = await tx.tableRequest.update({
                where: {id: requestId, venueId, status: {not: 'RESOLVED'}},
                data: {status: 'RESOLVED', resolvedAt: new Date()},
                include: {table: true},
            });
            if (updated.type === 'REQUEST_BILL_CASH' && updated.sessionId) {
                // The visit is over — end the session so any link/screenshot from
                // this sitting stops working, and the next diners get a fresh one.
                await tx.tableSession.updateMany({
                    where: {id: updated.sessionId, venueId, tableId: updated.tableId, status: 'ACTIVE'}, data: {status: 'CLOSED', closedAt: new Date()},
                });
            }
            return updated;
        }).catch(error => {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new NotFoundException('Active table request not found.');
            }
            throw error;
        });
        this.gateway.emitTableRequestEvent(venueId, 'table_request_updated', updated);
        return updated;
    }
}