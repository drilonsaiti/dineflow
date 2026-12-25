import {TableSession} from '../common/table-session.decorator';
import {Body, Controller, Get, Headers, Param, Patch, Post, Query, UseGuards} from '@nestjs/common';
import {OrdersService} from './orders.service';
import {PlaceOrderDto} from './dto/place-order.dto';
import {Public} from '../auth/public.decorator';
import {VenueScopeGuard} from '../common/venue-scope.guard';
import {CurrentUser, CurrentVenue} from '../common/current-user.decorator';
import {AuthenticatedUser} from '../auth/supabase-jwt.strategy';
import {OrderStatus, VenueRole} from '@prisma/client';
import {IsBoolean, IsIn, IsInt, Min} from 'class-validator';
import {Throttle} from '@nestjs/throttler';
import {SubmitFeedbackDto} from "./submit-feedback.dto";
import {Roles} from "../common/roles.decorator";
import {StaffPlaceOrderDto} from "./dto/staff-place-order.dto";

class AdvanceStatusDto {
    @IsIn(Object.values(OrderStatus))
    status!: OrderStatus;

    @IsInt()
    @Min(0)
    expectedVersion!: number;
}

class FireCourseDto {
    @IsInt() @Min(1) courseNumber!: number;
}

class CompleteItemDto {
    @IsBoolean() done!: boolean;
    @IsInt() @Min(0) expectedVersion!: number;
}

@Controller()
export class OrdersController {
    constructor(private readonly ordersService: OrdersService) {
    }

    // ----- Public customer flow (no auth — zero login by design) -----

    @Throttle({default: {limit: 30, ttl: 60_000}})
    @Public()
    @Post('public/orders')
    placeOrder(@Body() dto: PlaceOrderDto) {
        return this.ordersService.placeOrder(dto);
    }

    @Throttle({default: {limit: 300, ttl: 60_000}}) // polled by every guest phone at the table; counted per table + IP
    @Public()
    @Get('public/tables/:token/checkouts/:key')
    receipt(@Param('token') token: string, @Param('key') key: string, @TableSession() session: string) {
        return this.ordersService.checkoutReceipt(token, key, session);
    }

    @Throttle({default: {limit: 300, ttl: 60_000}}) // polled by every guest phone at the table; counted per table + IP
    @Public()
    @Get('public/orders/:orderId')
    trackOrder(@Param('orderId') orderId: string, @Query('table') tableToken: string, @TableSession() session: string) {
        return this.ordersService.getForCustomer(orderId, tableToken, session);
    }

    // ----- Staff dashboard (authenticated, venue-scoped) -----

    @Get('venues/:venueId/orders')
    @UseGuards(VenueScopeGuard)
    listForVenue(
        @CurrentVenue() scope: { venueId: string },
        @Query('station') station?: string,
        @Query('take') take?: string,
        @Query('skip') skip?: string,
    ) {
        return this.ordersService.listForVenue(scope.venueId, station, take === undefined ? undefined : Number(take) || 100, Math.max(0, Number(skip) || 0));
    }

    @Patch('venues/:venueId/orders/:orderId/items/:itemId')
    @UseGuards(VenueScopeGuard)
    complete(@CurrentVenue() scope: {venueId:string;role:string}, @Param('orderId') id: string,
        @Param('itemId') itemId: string, @Body() dto: CompleteItemDto, @CurrentUser() user: AuthenticatedUser) {
        return this.ordersService.setItemDone(scope.venueId,id,itemId,dto.done,dto.expectedVersion,user.id,scope.role);
    }

    @Patch('venues/:venueId/orders/:orderId/status')
    @UseGuards(VenueScopeGuard)
    advanceStatus(
        @CurrentVenue() scope: { venueId: string; role: string },
        @Param('orderId') orderId: string,
        @Body() dto: AdvanceStatusDto,
        @CurrentUser() user: AuthenticatedUser,
    ) {
        return this.ordersService.advanceStatus(scope.venueId, orderId, dto.status, user.id, scope.role, dto.expectedVersion);
    }

    @Get('venues/:venueId/tables/:tableId/orders')
    @UseGuards(VenueScopeGuard)
    listForTable(@CurrentVenue() scope: { venueId: string }, @Param('tableId') tableId: string) {
        return this.ordersService.listForTable(scope.venueId, tableId);
    }

    @Throttle({ default: { limit: 3, ttl: 60_000 } })
    @Public()
    @Post('public/orders/:orderId/feedback')
    submitFeedback(@Param('orderId') orderId: string, @Body() dto: SubmitFeedbackDto) {
        return this.ordersService.submitFeedback(orderId, dto);
    }

    @Throttle({default: {limit: 300, ttl: 60_000}}) // polled by every guest phone at the table; counted per table + IP
    @Public()
    @Get('public/tables/:token/tab')
    getTableTab(@Param('token') token: string, @TableSession() session: string) {
        return this.ordersService.getTableTab(token, session);
    }

    @Get('venues/:venueId/orders/:orderId')
    @UseGuards(VenueScopeGuard)
    getOne(@CurrentVenue() scope: { venueId: string }, @Param('orderId') orderId: string) {
        return this.ordersService.getOneForVenue(scope.venueId, orderId);
    }

    @Throttle({default: {limit: 300, ttl: 60_000}}) // polled by every guest phone at the table; counted per table + IP
    @Public()
    @Get('public/tables/:token/itemized-bill')
    getItemizedBill(@Param('token') token: string, @TableSession() session: string) {
        return this.ordersService.getItemizedBill(token, session);
    }

    @Patch('venues/:venueId/orders/:orderId/fire-course')
    @UseGuards(VenueScopeGuard)
    fireCourse(@CurrentVenue() scope: { venueId: string; role: string }, @CurrentUser() user: AuthenticatedUser, @Param('orderId') orderId: string, @Body() dto: FireCourseDto) {
        return this.ordersService.fireCourse(scope.venueId, orderId, dto.courseNumber, user.id, scope.role);
    }

    @Post('venues/:venueId/orders')
    @UseGuards(VenueScopeGuard)
    @Roles(VenueRole.OWNER, VenueRole.MANAGER, VenueRole.STAFF) // any front-of-house role can take an order this way, matching who's actually at the table
    placeOrderAsStaff(
        @CurrentVenue() scope: { venueId: string },
        @Body() dto: StaffPlaceOrderDto,
        @CurrentUser() user: AuthenticatedUser,
    ) {
        return this.ordersService.placeOrderAsStaff(scope.venueId, dto, user.id);
    }
}
