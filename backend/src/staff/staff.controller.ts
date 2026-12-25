import {Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards} from '@nestjs/common';
import {StaffService} from './staff.service';
import {InviteStaffDto} from './dto/invite-staff.dto';
import {VenueScopeGuard} from '../common/venue-scope.guard';
import {Roles} from '../common/roles.decorator';
import {CurrentUser, CurrentVenue} from '../common/current-user.decorator';
import {AuthenticatedUser} from '../auth/supabase-jwt.strategy';
import {VenueRole} from '@prisma/client';

@Controller('venues/:venueId/staff')
@UseGuards(VenueScopeGuard)
export class StaffController {
    constructor(private readonly staffService: StaffService) {
    }

    @Get()
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    list(@CurrentVenue() scope: { venueId: string }) {
        return this.staffService.list(scope.venueId);
    }

    @Post('invite')
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    invite(@CurrentVenue() scope: { venueId: string; role: VenueRole }, @Body() dto: InviteStaffDto, @CurrentUser() user: AuthenticatedUser) {
        return this.staffService.invite(scope.venueId, dto, user.id, scope.role);
    }

    @Delete(':userId')
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    remove(
        @CurrentVenue() scope: { venueId: string; role: VenueRole },
        @Param('userId', ParseUUIDPipe) userId: string,
        @CurrentUser() user: AuthenticatedUser,
    ) {
        return this.staffService.remove(scope.venueId, userId, user.id, scope.role);
    }

    @Get('shifts')
    shifts(@CurrentVenue() scope: { venueId: string }, @Query('from') from?: string, @Query('to') to?: string) {
        return this.staffService.listShifts(scope.venueId, from ? new Date(from) : undefined, to ? new Date(to) : undefined);
    }

    @Post('shifts')
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    createShift(@CurrentVenue() scope: { venueId: string }, @Body() body: {userId: string; startsAt: string; endsAt: string; note?: string}) {
        return this.staffService.createShift(scope.venueId, body.userId, new Date(body.startsAt), new Date(body.endsAt), body.note);
    }

    @Post('shifts/:shiftId/swap')
    requestSwap(@CurrentVenue() scope: { venueId: string }, @Param('shiftId') shiftId: string, @CurrentUser() user: AuthenticatedUser, @Body('targetId') targetId?: string) {
        return this.staffService.requestSwap(scope.venueId, shiftId, user.id, targetId);
    }

    @Get('shift-swaps')
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    swapRequests(@CurrentVenue() scope: { venueId: string }) {
        return this.staffService.listSwapRequests(scope.venueId);
    }

    @Patch('shift-swaps/:requestId')
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    resolveSwap(@CurrentVenue() scope: { venueId: string }, @Param('requestId') requestId: string, @Body('approve') approve: boolean) {
        return this.staffService.resolveSwap(scope.venueId, requestId, approve === true);
    }

    @Get('shift-offers')
    shiftOffers(@CurrentVenue() scope: { venueId: string }, @CurrentUser() user: AuthenticatedUser) {
        return this.staffService.listShiftOffers(scope.venueId, user.id);
    }

    @Post('shift-swaps/:requestId/accept')
    acceptShiftOffer(@CurrentVenue() scope: { venueId: string }, @Param('requestId') requestId: string, @CurrentUser() user: AuthenticatedUser) {
        return this.staffService.respondToSwap(scope.venueId, requestId, user.id);
    }

    @Get('notifications')
    notifications(@CurrentVenue() scope: { venueId: string }, @CurrentUser() user: AuthenticatedUser) {
        return this.staffService.listNotifications(scope.venueId, user.id);
    }

    @Patch('notifications/:notificationId/read')
    markNotificationRead(@CurrentVenue() scope: { venueId: string }, @Param('notificationId') notificationId: string, @CurrentUser() user: AuthenticatedUser) {
        return this.staffService.markNotificationRead(scope.venueId, user.id, notificationId);
    }
}
