import {BadRequestException, ForbiddenException, GoneException, Injectable, NotFoundException} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {PrismaService} from '../prisma/prisma.service';
import {requiredAppUrl} from '../common/app-urls';
import {InviteStaffDto} from './dto/invite-staff.dto';
import {staffPinPassword} from './staff-pin';
import {VenueRole} from '@prisma/client';
import {randomUUID} from 'crypto';

type StaffNotificationRow = {id: string; venueId: string; userId: string; kind: string; title: string; message: string; link: string | null; createdAt: Date; readAt: Date | null};

@Injectable()
export class StaffService {
    private readonly adminClient: SupabaseClient;
    private readonly appUrl: string;
    private readonly pinSecret: string;

    constructor(
        private readonly prisma: PrismaService,
        config: ConfigService,
    ) {
        this.appUrl = requiredAppUrl('PUBLIC_APP_URL', key => config.get<string>(key));
        this.pinSecret = config.getOrThrow('STAFF_PIN_SECRET');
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

    private checkInviteRole(actorRole: VenueRole, role: VenueRole) {
        if (role === 'OWNER' || (actorRole !== 'OWNER' && (actorRole !== 'MANAGER' || role === 'MANAGER'))) {
            throw new ForbiddenException('You cannot grant that role.');
        }
    }

    async invite(venueId: string, dto: InviteStaffDto, inviterId: string, actorRole: VenueRole) {
        this.checkInviteRole(actorRole, dto.role);
        const email = dto.email.trim().toLowerCase();
        const invitation = await this.prisma.staffInvitation.create({
            data: {venueId, email, role: dto.role, inviterId, expiresAt: new Date(Date.now() + 86400000)},
        });
        const {error} = await this.adminClient.auth.signInWithOtp({
            email, options: {emailRedirectTo: new URL(`/staff-invite/${invitation.id}`, this.appUrl).href},
        });
        if (error) {
            await this.prisma.staffInvitation.deleteMany({where: {id: invitation.id}});
            throw new BadRequestException('Unable to send the invitation email.');
        }
        return {sent: true};
    }

    async acceptInvite(id: string, userId: string, email: string, pin: string) {
        const normalizedEmail = email.trim().toLowerCase();
        return this.prisma.$transaction(async tx => {
            const invite = await tx.staffInvitation.findFirst({where: {id, email: normalizedEmail, expiresAt: {gt: new Date()}}});
            if (!invite) throw new GoneException('Invitation expired or belongs to a different account.');
            await tx.$queryRaw`SELECT id FROM "Venue" WHERE id = ${invite.venueId}::uuid FOR UPDATE`;
            const consumed = await tx.staffInvitation.deleteMany({where: {id, expiresAt: {gt: new Date()}}});
            if (!consumed.count) throw new GoneException('Invitation already used.');
            const inviter = await tx.venueMembership.findUnique({where: {userId_venueId: {userId: invite.inviterId, venueId: invite.venueId}}});
            if (!inviter) throw new ForbiddenException();
            this.checkInviteRole(inviter.role, invite.role);
            const existing = await tx.venueMembership.findUnique({where: {userId_venueId: {userId, venueId: invite.venueId}}});
            if (existing) throw new BadRequestException('Already a member of this venue.');
            const venue = await tx.venue.findUniqueOrThrow({where: {id: invite.venueId}});
            if (await tx.venueMembership.count({where: {venueId: venue.id}}) >= venue.maxStaff) {
                throw new BadRequestException('This venue has reached its staff limit.');
            }
            await tx.venueMembership.create({data: {userId, venueId: venue.id, role: invite.role}});
            // An owner's account must not become PIN-protected (PIN login
            // refuses owners anyway). They keep signing in with the email link.
            if (await tx.venueMembership.count({where: {userId, role: 'OWNER'}})) {
                return {venueId: venue.id, pinSet: false};
            }
            const {error} = await this.adminClient.auth.admin.updateUserById(userId, {
                password: staffPinPassword(normalizedEmail, pin, this.pinSecret),
            });
            if (error) throw new BadRequestException('Could not set your PIN.');
            return {venueId: venue.id, pinSet: true};
        });
    }

    async remove(venueId: string, membershipUserId: string, requestingUserId: string, actorRole: VenueRole) {
        if (membershipUserId === requestingUserId) {
            throw new BadRequestException("You can't remove yourself from the venue.");
        }
        return this.prisma.withVenueScope(venueId, async (tx) => {
            // Lock the venue so two concurrent removals can't both pass the
            // "last owner" check below.
            await tx.$queryRaw`SELECT id FROM "Venue" WHERE id = ${venueId}::uuid FOR UPDATE`;
            const target = await tx.venueMembership.findUnique({where: {userId_venueId: {userId: membershipUserId, venueId}}});
            if (!target) throw new NotFoundException('Staff member not found.');
            assertCanRemove(actorRole, target.role);
            if (target.role === 'OWNER' && await tx.venueMembership.count({where: {venueId, role: 'OWNER'}}) <= 1) {
                throw new BadRequestException('A venue must keep at least one owner.');
            }
            await tx.staffTableAssignment.deleteMany({where: {venueId, userId: membershipUserId}});
            return tx.venueMembership.delete({where: {userId_venueId: {userId: membershipUserId, venueId}}});
        });
    }
}

/** Who may remove whom. Owners can remove anyone (the last owner is protected
 * separately); managers can only remove floor and station roles, never an
 * owner or another manager. Mirrors checkInviteRole. */
export function assertCanRemove(actorRole: VenueRole | string, targetRole: VenueRole | string) {
    if (actorRole === 'OWNER') return;
    if (actorRole === 'MANAGER' && !['OWNER', 'MANAGER'].includes(targetRole)) return;
    throw new ForbiddenException('You cannot remove someone with that role.');
}
