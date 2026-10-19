import {BadRequestException, Injectable} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {PrismaService} from '../prisma/prisma.service';
import {InviteStaffDto} from './dto/invite-staff.dto';
import {staffPinPassword} from './staff-pin';
import {randomUUID} from 'crypto';

type StaffNotificationRow = {id: string; venueId: string; userId: string; kind: string; title: string; message: string; link: string | null; createdAt: Date; readAt: Date | null};

@Injectable()
export class StaffService {
    private readonly adminClient: SupabaseClient;
    private readonly pinSecret: string;

    constructor(
        private readonly prisma: PrismaService,
        config: ConfigService,
    ) {
        this.pinSecret = config.getOrThrow('SUPABASE_SERVICE_ROLE_KEY');
        // service_role key — same one StorageService already uses — required for
        // the admin.inviteUserByEmail / admin.listUsers calls below. Never sent
        // to the frontend.
        this.adminClient = createClient(
            config.getOrThrow('SUPABASE_URL'),
            config.getOrThrow('SUPABASE_SERVICE_ROLE_KEY'),
        );
    }

    async list(venueId: string) {
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.venueMembership.findMany({
                where: {venueId},
                include: {user: {select: {id: true, email: true, fullName: true}}},
                orderBy: {createdAt: 'asc'},
            }),
        );
    }

    async listShifts(venueId: string, from?: Date, to?: Date) {
        return this.prisma.withVenueScope(venueId, (tx) => tx.staffShift.findMany({
            where: {venueId, ...(from || to ? {startsAt: { ...(from ? {gte: from} : {}), ...(to ? {lt: to} : {}) }} : {})},
            include: {user: {select: {id: true, fullName: true, email: true}}},
            orderBy: {startsAt: 'asc'},
        }));
    }

    async createShift(venueId: string, userId: string, startsAt: Date, endsAt: Date, note?: string) {
        if (!(startsAt < endsAt)) throw new BadRequestException('Shift end must be after its start.');
        const member = await this.prisma.venueMembership.findUnique({where: {userId_venueId: {userId, venueId}}});
        if (!member) throw new BadRequestException('Choose a staff member from this venue.');
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const shift = await tx.staffShift.create({data: {venueId, userId, startsAt, endsAt, note}, include: {user: {select: {fullName: true}}}});
            await tx.$executeRaw`INSERT INTO "StaffNotification" ("id", "venueId", "userId", "kind", "title", "message", "link") VALUES (${randomUUID()}, ${venueId}::uuid, ${userId}::uuid, 'SHIFT_ASSIGNED', 'New shift assigned', ${`${shift.user.fullName ?? 'You'} have a shift on ${startsAt.toLocaleString()}.`}, ${`/admin/${venueId}/schedule`})`;
            return shift;
        });
    }

    async requestSwap(venueId: string, shiftId: string, requesterId: string, targetId?: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const shift = await tx.staffShift.findFirst({where: {id: shiftId, venueId, userId: requesterId}, include: {user: {select: {fullName: true}}}});
            if (!shift) throw new BadRequestException('You can offer only one of your own shifts.');
            const recipients = targetId
                ? await tx.venueMembership.findMany({where: {venueId, userId: targetId}, select: {userId: true}})
                : await tx.venueMembership.findMany({where: {venueId, userId: {not: requesterId}}, select: {userId: true}});
            if (!recipients.length) throw new BadRequestException('No other team members can receive this offer.');
            const request = await tx.shiftSwapRequest.create({data: {shiftId, requesterId, targetId}});
            for (const recipient of recipients) {
                await tx.$executeRaw`INSERT INTO "StaffNotification" ("id", "venueId", "userId", "kind", "title", "message", "link") VALUES (${randomUUID()}, ${venueId}::uuid, ${recipient.userId}::uuid, 'SHIFT_SWAP_OFFER', 'A teammate offered a shift', ${`${shift.user.fullName ?? 'A teammate'} needs someone to take ${shift.startsAt.toLocaleString()}.`}, ${`/admin/${venueId}/schedule`})`;
            }
            return request;
        });
    }

    async respondToSwap(venueId: string, requestId: string, responderId: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const request = await tx.shiftSwapRequest.findFirst({where: {id: requestId, status: 'PENDING', shift: {venueId}}, include: {shift: true, requester: {select: {fullName: true}}}});
            if (!request || request.requesterId === responderId) throw new BadRequestException('This shift offer is no longer available.');
            if (request.targetId && request.targetId !== responderId) throw new BadRequestException('This shift offer was sent to another team member.');
            await tx.staffShift.update({where: {id: request.shiftId}, data: {userId: responderId}});
            const updated = await tx.shiftSwapRequest.update({where: {id: requestId}, data: {targetId: responderId, status: 'ACCEPTED'}});
            await tx.$executeRaw`INSERT INTO "StaffNotification" ("id", "venueId", "userId", "kind", "title", "message", "link") VALUES (${randomUUID()}, ${venueId}::uuid, ${request.requesterId}::uuid, 'SHIFT_SWAP_ACCEPTED', 'Your shift offer was accepted', ${`${request.requester.fullName ?? 'A teammate'} is covered for your ${request.shift.startsAt.toLocaleString()} shift.`}, ${`/admin/${venueId}/schedule`})`;
            return updated;
        });
    }

    async listShiftOffers(venueId: string, userId: string) {
        return this.prisma.withVenueScope(venueId, (tx) => tx.shiftSwapRequest.findMany({
            where: {status: 'PENDING', requesterId: {not: userId}, shift: {venueId}, OR: [{targetId: null}, {targetId: userId}]},
            include: {shift: {include: {user: {select: {fullName: true, email: true}}}}, requester: {select: {fullName: true, email: true}}},
            orderBy: {createdAt: 'desc'},
        }));
    }

    async listNotifications(venueId: string, userId: string) {
        return this.prisma.withVenueScope(venueId, (tx) => tx.$queryRaw<StaffNotificationRow[]>`SELECT "id", "venueId", "userId", "kind", "title", "message", "link", "createdAt", "readAt" FROM "StaffNotification" WHERE "venueId" = ${venueId}::uuid AND "userId" = ${userId}::uuid ORDER BY "createdAt" DESC LIMIT 30`);
    }

    async markNotificationRead(venueId: string, userId: string, notificationId: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await tx.$executeRaw`UPDATE "StaffNotification" SET "readAt" = NOW() WHERE "id" = ${notificationId} AND "venueId" = ${venueId}::uuid AND "userId" = ${userId}::uuid AND "readAt" IS NULL`;
            return {success: true};
        });
    }

    async listSwapRequests(venueId: string) {
        return this.prisma.withVenueScope(venueId, (tx) => tx.shiftSwapRequest.findMany({where: {shift: {venueId}}, include: {shift: true, requester: {select: {id: true, fullName: true, email: true}}, target: {select: {id: true, fullName: true, email: true}}}, orderBy: {createdAt: 'desc'}}));
    }

    async resolveSwap(venueId: string, requestId: string, approve: boolean) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const request = await tx.shiftSwapRequest.findFirst({where: {id: requestId, shift: {venueId}, status: 'PENDING'}, include: {shift: true}});
            if (!request) throw new BadRequestException('This swap request is no longer pending.');
            const status = approve ? 'APPROVED' : 'DECLINED';
            if (approve) {
                if (!request.targetId) throw new BadRequestException('Select a staff member before approving this swap.');
                await tx.staffShift.update({where: {id: request.shiftId}, data: {userId: request.targetId}});
            }
            return tx.shiftSwapRequest.update({where: {id: requestId}, data: {status}});
        });
    }

    /** Invites by email via Supabase's admin API — creates the auth user if
     * they don't exist yet and sends them a magic-link-style invite email,
     * then grants venue membership immediately so clicking the link drops
     * them straight into the venue rather than a separate "accept" step. */
    async invite(venueId: string, dto: InviteStaffDto) {
        const email = dto.email.trim().toLowerCase();
        const venue = await this.prisma.venue.findUniqueOrThrow({where: {id: venueId}});
        const currentCount = await this.prisma.venueMembership.count({where: {venueId}});
        if (currentCount >= venue.maxStaff) {
            throw new BadRequestException(
                `Your plan (${venue.plan}) allows up to ${venue.maxStaff} staff members. Upgrade to add more.`,
            );
        }

        // Look up first — inviteUserByEmail errors if the email already has an
        // account (e.g. they're staff at another venue on this platform).
        const {data: existing} = await this.adminClient.auth.admin.listUsers();
        const found = existing.users.find((u) => u.email?.trim().toLowerCase() === email);

        let userId: string;
        if (found) {
            // Reset the internal Supabase password so the owner's freshly-set
            // PIN is always the one that works, even for an existing account.
            const {error} = await this.adminClient.auth.admin.updateUserById(found.id, {password: staffPinPassword(email, dto.pin, this.pinSecret)});
            if (error) throw new BadRequestException(error.message);
            userId = found.id;
        } else {
            const {data, error} = await this.adminClient.auth.admin.createUser({
                email,
                password: staffPinPassword(email, dto.pin, this.pinSecret),
                email_confirm: true, // skip the confirmation-email step entirely — owner is vouching for this person directly
            });
            if (error || !data.user) throw new BadRequestException(error?.message ?? 'Could not create account');
            userId = data.user.id;
        }

        await this.prisma.user.upsert({
            where: {id: userId},
            update: {email},
            create: {id: userId, email},
        });

        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.venueMembership.upsert({
                where: {userId_venueId: {userId, venueId}},
                update: {role: dto.role},
                create: {userId, venueId, role: dto.role},
            }),
        );
    }

    async remove(venueId: string, membershipUserId: string, requestingUserId: string) {
        if (membershipUserId === requestingUserId) {
            throw new BadRequestException("You can't remove yourself from the venue.");
        }
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.venueMembership.delete({where: {userId_venueId: {userId: membershipUserId, venueId}}}),
        );
    }
}
