import {ConflictException, ForbiddenException, Injectable, NotFoundException} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service';

@Injectable()
export class TableAssignmentsService {
    constructor(private readonly prisma: PrismaService) {
    }

    list(venueId: string) {
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.staffTableAssignment.findMany({
                where: {venueId},
                include: {table: true, user: {select: {id: true, email: true, fullName: true}}},
            }),
        );
    }

    claim(venueId: string, tableId: string, userId: string) {
        return this.prisma.withVenueScope(venueId, async tx => {
            const table = await tx.table.findFirst({where: {id: tableId, venueId}, select: {id: true}});
            if (!table) throw new NotFoundException('Table not found.');
            await tx.$queryRaw`SELECT id FROM "Table" WHERE id = ${tableId}::uuid AND "venueId" = ${venueId}::uuid FOR UPDATE`;
            const owner = await tx.staffTableAssignment.findUnique({where: {tableId}});
            if (owner && owner.userId !== userId) throw new ConflictException('The current server must release this table first.');
            return tx.staffTableAssignment.upsert({
                where: {tableId, venueId},
                update: {userId},
                create: {venueId, tableId, userId},
                include: {table: true, user: {select: {id: true, email: true, fullName: true}}},
            });
        });
    }

    async release(venueId: string, tableId: string, requestingUserId: string, isManagerOrOwner: boolean) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const existing = await tx.staffTableAssignment.findUnique({where: {tableId, venueId}});
            if (!existing) return {released: true};
            if (existing.userId !== requestingUserId && !isManagerOrOwner) {
                throw new ForbiddenException('Only the assigned staff member or a manager can release this table.');
            }
            await tx.staffTableAssignment.deleteMany({where: {tableId, venueId, ...(isManagerOrOwner ? {} : {userId: requestingUserId})}});
            return {released: true};
        });
    }
}