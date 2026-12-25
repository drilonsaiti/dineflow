import {Throttle} from '@nestjs/throttler';
import {Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Post, UseGuards} from '@nestjs/common';
import {VenueRole} from '@prisma/client';
import {IsIn} from 'class-validator';
import {Public} from '../auth/public.decorator';
import {CurrentVenue} from '../common/current-user.decorator';
import {Roles} from '../common/roles.decorator';
import {VenueScopeGuard} from '../common/venue-scope.guard';
import {PrinterService} from './printer.service';

class PrintResult {
    @IsIn(['PRINTED', 'FAILED']) status!: 'PRINTED' | 'FAILED';
}

@Controller()
export class PrinterController {
    constructor(private readonly printer: PrinterService) {}

    @Post('venues/:venueId/printer-agent')
    @UseGuards(VenueScopeGuard)
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    rotate(@CurrentVenue() venue: {venueId: string}) { return this.printer.rotate(venue.venueId); }

    @Delete('venues/:venueId/printer-agent')
    @UseGuards(VenueScopeGuard)
    @Roles(VenueRole.OWNER, VenueRole.MANAGER)
    revoke(@CurrentVenue() venue: {venueId: string}) { return this.printer.revoke(venue.venueId); }

    @Get('venues/:venueId/print-jobs/attention')
    @UseGuards(VenueScopeGuard)
    attention(@CurrentVenue() venue: {venueId: string}) { return this.printer.attention(venue.venueId); }

    @Post('venues/:venueId/print-jobs/:id/retry')
    @UseGuards(VenueScopeGuard)
    retry(@CurrentVenue() venue: {venueId: string}, @Param('id', ParseUUIDPipe) id: string) {
        return this.printer.retry(venue.venueId, id);
    }

    @Throttle({default: {limit: 120, ttl: 60_000}}) // per printer credential
    @Public()
    @Post('printer-agent/claim')
    async claim(@Headers('x-printer-token') token: string) { return {job: await this.printer.claim(token)}; }

    @Throttle({default: {limit: 120, ttl: 60_000}})
    @Public()
    @Post('printer-agent/jobs/:id/result')
    complete(@Headers('x-printer-token') token: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: PrintResult) {
        return this.printer.complete(token, id, body.status);
    }
}
