import {ForbiddenException, Injectable, NotFoundException} from '@nestjs/common';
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