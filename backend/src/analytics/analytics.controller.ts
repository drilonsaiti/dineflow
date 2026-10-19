import {Controller, Get, Query, Res, UseGuards} from '@nestjs/common';
import {AnalyticsService} from './analytics.service';
import {VenueScopeGuard} from '../common/venue-scope.guard';
import {Roles} from '../common/roles.decorator';
import {CurrentVenue} from '../common/current-user.decorator';
import {VenueRole} from '@prisma/client';
import {Response} from 'express';

@Controller('venues/:venueId/analytics')
@UseGuards(VenueScopeGuard)
@Roles(VenueRole.OWNER, VenueRole.MANAGER) // section 3: analytics is owner/manager, not floor staff
export class AnalyticsController {
    constructor(private readonly analyticsService: AnalyticsService) {
    }

    private parseSince(since?: string): Date | undefined {
        if (!since) return undefined;
        const d = new Date(since);
        return Number.isNaN(d.getTime()) ? undefined : d;
    }

    @Get('summary')
    getSummary(@CurrentVenue() scope: { venueId: string }) {
        return this.analyticsService.getSummary(scope.venueId);
    }

    @Get('avg-time-to-ready')
    getAvgTimeToReady(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getAvgTimeToReady(scope.venueId, this.parseSince(since));
    }

    @Get('best-sellers')
    getBestSellers(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getBestSellers(scope.venueId, this.parseSince(since));
    }

    @Get('busiest-tables')
    getBusiestTables(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getBusiestTables(scope.venueId, this.parseSince(since));
    }

    @Get('busiest-hours')
    getBusiestHours(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getBusiestHours(scope.venueId, this.parseSince(since));
    }

    @Get('feedback')
    getFeedback(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getFeedbackSummary(scope.venueId, this.parseSince(since));
    }

    @Get('z-report')
    getZReport(@CurrentVenue() scope: { venueId: string }, @Query('date') date?: string) {
        const parsed = date ? new Date(date) : undefined;
        return this.analyticsService.getZReport(scope.venueId, parsed);
    }

    @Get('export.csv')
    async exportCsv(
        @CurrentVenue() scope: { venueId: string },
        @Query('since') since: string | undefined,
        @Query('until') until: string | undefined,
        @Res() res: Response,
    ) {
        const csv = await this.analyticsService.exportOrdersCsv(
            scope.venueId,
            this.parseSince(since),
            until ? new Date(until) : undefined,
        );
        res.set({
            'Content-Type': 'text/csv',
            'Content-Disposition': `attachment; filename="orders-export-${new Date().toISOString().slice(0, 10)}.csv"`,
        });
        res.send(csv);
    }

    @Get('table-turnover')
    getTableTurnover(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getAverageTableTurnover(scope.venueId, this.parseSince(since));
    }

    @Get('staff-performance')
    getStaffPerformance(@CurrentVenue() scope: { venueId: string }, @Query('since') since?: string) {
        return this.analyticsService.getStaffPerformance(scope.venueId, this.parseSince(since));
    }
}
