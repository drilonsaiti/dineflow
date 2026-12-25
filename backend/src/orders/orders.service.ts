import {venueDate} from '../common/venue-day';
import {availableAt, checkedCents, MAX_LINES, MAX_QUANTITY, selectOptions} from '../menu/order-selection';
import {createHash} from 'node:crypto';
import {cartVersion} from '../table-cart/cart-version';
import {BadRequestException, ConflictException, ForbiddenException, GoneException, Injectable, NotFoundException,} from '@nestjs/common';
import {OrderStatus} from '@prisma/client';
import {PrismaService} from '../prisma/prisma.service';
import {PlaceOrderDto} from './dto/place-order.dto';
import {assertValidTransition} from './order-status.machine';
import {OrdersGateway} from './orders.gateway';
import {TablesService} from '../tables/tables.service';
import {NotificationsService} from '../notifications/notifications.service';
import {MenuService} from "../menu/menu.service";
import {SubmitFeedbackDto} from "./submit-feedback.dto";
import {PrinterService} from "../printer/printer.service";
import { StaffPlaceOrderDto } from "./dto/staff-place-order.dto";

const statusTicket = {
                    items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}},
                    table: true,
                    statusEvents: {
                        orderBy: {changedAt: 'desc'},
                        take: 1,
                        include: {changedBy: {select: {id: true, email: true, fullName: true}}}
                    },
                } as const;

@Injectable()
export class OrdersService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly gateway: OrdersGateway,
        private readonly tablesService: TablesService,
        private readonly notifications: NotificationsService,
        private readonly menuService: MenuService,
        private readonly printer: PrinterService,
    ) {
    }

    // ---------- Customer-facing (public, no auth — section 3/11) ----------

    /** Resolves the table from its opaque token; used by the public menu page
     * and by placeOrder. Handles the "deactivated table" edge case (section 18)
     * with a clear error rather than a crash. */
    async resolveTable(tableToken: string) {
        const table = await this.prisma.table.findUnique({
            where: {token: tableToken},
            include: {venue: true},
        });
        if (!table) throw new NotFoundException('This QR code is not recognized.');
        if (!table.isActive) {
            throw new GoneException('This table is no longer active. Please ask staff for help.');
        }
        return table;
    }

    async placeOrder(dto: PlaceOrderDto) {
        const table = await this.tablesService.resolveByToken(dto.tableToken);
        let locationFlagged = false;
        const venue = await this.prisma.venue.findUnique({ where: { id: table.venueId } });
        if (venue?.latitude != null && venue?.longitude != null && dto.customerLatitude != null && dto.customerLongitude != null) {
            const distance = this.distanceMeters(venue.latitude, venue.longitude, dto.customerLatitude, dto.customerLongitude);
            if (distance > 300) locationFlagged = true;
        }

        const result = await this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, dto.sessionToken, true);
            const signature = this.checkoutSignature([visit.id, dto.cartVersion, dto.customerName, dto.customerPhone, dto.note]);
            const previous = await tx.order.findUnique({where: {venueId_checkoutKey: {venueId: table.venueId, checkoutKey: dto.checkoutKey}}});
            if (previous) {
                if (previous.checkoutSignature !== signature) throw new ConflictException('This checkout key belongs to a different order.');
                return {order: previous, stockChanged: false, replay: true};
            }
            const twoMinutesAgo = new Date(Date.now() - 2 * 60_000);
            const recentOrderCount = await tx.order.count({
                where: { tableId: table.id, createdAt: { gte: twoMinutesAgo } },
            });
            if (recentOrderCount >= 5) {
                throw new BadRequestException(
                    'Too many orders placed for this table recently. Please wait a moment or ask a staff member for help.',
                );
            }

            const cartItems = await tx.tableCartItem.findMany({ where: { tableId: table.id, sessionId: visit.id } });
            if (cartVersion(cartItems) !== dto.cartVersion) throw new ConflictException('Your table cart changed. Review it before placing the order.');
            if (cartItems.length === 0) throw new BadRequestException('Your cart is empty.');

            const itemsInput = cartItems.map((c) => ({
                menuItemId: c.menuItemId,
                quantity: c.quantity,
                note: c.note ?? undefined,
                modifiers: c.modifierOptionIds.map((id) => ({ modifierOptionId: id })),
                addedByLabel: c.addedByLabel ?? undefined,
            }));

            const built = await this.buildAndCreateOrder(tx, table.venueId, table.id, itemsInput, {
                customerName: dto.customerName,
                customerPhone: dto.customerPhone,
                note: dto.note,
                locationFlagged,
                sessionId: visit.id, checkoutKey: dto.checkoutKey, signature,
            });

            await tx.tableCartItem.deleteMany({where: {sessionId: visit.id, id: {in: cartItems.map(line => line.id)}}});
            return {...built, replay: false};
        });

        if (!result.replay) {
            this.gateway.emitOrderEvent(table.venueId, 'order_created', result.order);
            if (result.stockChanged) await this.menuService.invalidatePublicMenuCache(table.venueId);
        }
        return {id: result.order.id, dailyNumber: result.order.dailyNumber, status: result.order.status};
    }


    async checkoutReceipt(token: string, checkoutKey: string, sessionToken: string) {
        const table = await this.tablesService.resolveByToken(token);
        return this.prisma.withVenueScope(table.venueId, async tx => {
            const visit = await this.tablesService.readVisit(tx, table.id, table.venueId, sessionToken);
            const order = await tx.order.findFirst({where: {sessionId: visit.id, checkoutKey, placedByUserId: null}, select: {id: true}});
            if (!order) throw new NotFoundException('No ticket was placed for this checkout.');
            return order;
        });
    }

    /** Polled by the customer's tracking screen every few seconds (section 11). */
    async getForCustomer(orderId: string, tableToken: string, sessionToken: string) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async tx => {
            const visit = await this.tablesService.readVisit(tx, table.id, table.venueId, sessionToken);
            const receipt = await tx.order.findFirst({where: {id: orderId, sessionId: visit.id, venueId: table.venueId}, select: {
                id: true, status: true, dailyNumber: true, totalCents: true, currency: true, customerName: true,
                items: {select: {id: true, quantity: true, lineTotalCents: true, note: true, itemName: true, menuItem: {select: {name: true}}}},
            }});
            if (!receipt) throw new NotFoundException('Order not found.');
            return {...receipt, items: receipt.items.map(({itemName, menuItem, ...line}) => ({...line, menuItem: {name: itemName ?? menuItem.name}}))};
        });
    }

    // ---------- Staff-facing (authenticated, venue-scoped) ----------

    async listForVenue(venueId: string, station?: string, take?: number, skip = 0) {
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.order.findMany({
                where: { venueId, status: { notIn: [OrderStatus.SERVED, OrderStatus.CANCELLED] }, ...(station ? { items: { some: {stationName: station.toLowerCase()} } } : {}) },
                include: {
                    placedBy: {select: {fullName: true, email: true}},
                    items: {
                        where: station ? {stationName: station.toLowerCase()} : undefined,
                        include: {
                            menuItem: {include: {category: true,tags:{include:{tag:true}}}},
                            modifiers: {include: {modifierOption: true}}
                        }
                    },
                    table: true,
                    statusEvents: {
                        orderBy: {changedAt: 'desc'},
                        take: 1,
                        include: {changedBy: {select: {id: true, email: true, fullName: true}}},
                    },
                },
                orderBy: [{createdAt: 'asc'}, {id: 'asc'}],
                // Open tickets only, oldest first. Capped so tickets left open
                // for days can't make every dashboard refresh unbounded.
                take: Math.max(1, Math.min(take ?? 200, 200)),
                skip,
            }),
        );
    }

    async setItemDone(venueId: string, orderId: string, itemId: string, done: boolean, expectedVersion: number, userId: string, role: string) {
        const result = await this.prisma.withVenueScope(venueId, async tx => {
            await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId}::uuid AND "venueId" = ${venueId}::uuid FOR UPDATE`;
            const order = await tx.order.findFirst({where: {id: orderId, venueId}, include: {items: true}});
            const item = order?.items.find(line => line.id === itemId);
            if (!order || !item) throw new NotFoundException('Ticket item not found.');
            if (!['OWNER','MANAGER'].includes(role) && (!['KITCHEN','BAR'].includes(role) || (item.stationName ?? 'kitchen').toUpperCase() !== role)) {
                throw new ForbiddenException('Only your station can prepare this item.');
            }
            if (['SERVED','CANCELLED'].includes(order.status)) throw new ConflictException('Ticket is closed.');
            const same = Boolean(item.completedAt) === done;
            if (same && [expectedVersion, expectedVersion + 1].includes(order.version)) return {order, changed: false};
            if (order.version !== expectedVersion) throw new ConflictException('Ticket changed. Review it and try again.');
            await tx.orderItem.update({where: {id: itemId}, data: {completedAt: done ? new Date() : null}});
            const allDone = order.items.every(line => line.id === itemId ? done : Boolean(line.completedAt));
            const path: OrderStatus[] = [];
            if (order.status === 'RECEIVED') path.push('VIEWED');
            if (order.status !== 'PREPARING' && order.status !== 'READY') path.push('PREPARING');
            if (allDone && order.status !== 'READY') path.push('READY');
            if (!allDone && order.status === 'READY') path.push('PREPARING');
            let status = order.status;
            for (const next of path) {
                assertValidTransition(status,next);
                await tx.orderStatusEvent.create({data:{orderId, status:next, changedByUserId:userId}});
                status = next;
            }
            const updated = await tx.order.update({where:{id:orderId},data:{status,version:{increment:1}}});
            return {order:updated,changed:true};
        });
        if (result.changed) this.gateway.emitOrderEvent(venueId,'order_updated',result.order);
        return {id:orderId,version:result.order.version,status:result.order.status};
    }

    async advanceStatus(
        venueId: string,
        orderId: string,
        toStatus: OrderStatus,
        staffUserId: string,
        staffRole: string,
        expectedVersion: number,
    ) {
        const result = await this.prisma.withVenueScope(venueId, async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId}::uuid AND "venueId" = ${venueId}::uuid FOR UPDATE`;
            const order = await tx.order.findUnique({where: {id: orderId}});
            if (!order || order.venueId !== venueId) throw new NotFoundException('Order not found.');

            if (!['OWNER', 'MANAGER'].includes(staffRole)) {
                if (toStatus === 'SERVED') {
                    const claim = await tx.staffTableAssignment.findFirst({where: {venueId, tableId: order.tableId, userId: staffUserId}});
                    if (staffRole !== 'STAFF' || !claim) throw new ForbiddenException('Dispatch requires your table claim.');
                } else {
                    if (toStatus === 'CANCELLED' || !['KITCHEN', 'BAR'].includes(staffRole)) throw new ForbiddenException('This action requires a manager.');
                    const lines = await tx.orderItem.findMany({where: {orderId}, select: {stationName: true}});
                    if (!lines.length || lines.some(line => (line.stationName ?? 'Kitchen').toUpperCase() !== staffRole)) {
                        throw new ForbiddenException('This ticket includes another station.');
                    }
                }
            }

            if (order.status === toStatus && order.version === expectedVersion + 1) {
                return {order: await tx.order.findUniqueOrThrow({where: {id: orderId}, include: statusTicket}), changed: false};
            }
            if (order.version !== expectedVersion) throw new ConflictException('This ticket changed. Refresh and try again.');

            try {
                assertValidTransition(order.status, toStatus);
            } catch (e) {
                throw new BadRequestException((e as Error).message);
            }

            if ((toStatus === 'READY' || toStatus === 'SERVED') && await tx.orderItem.count({where:{orderId,completedAt:null}})) {
                throw new ConflictException('Complete every item before dispatch.');
            }
            const updated = await tx.order.update({
                where: {id: orderId},
                data: {status: toStatus, version: {increment: 1}, statusEvents: {create: {status: toStatus, changedByUserId: staffUserId}}},
                include: statusTicket,
            });

            if (toStatus === OrderStatus.CANCELLED) {
                const prepared = await tx.orderStatusEvent.count({where: {orderId, status: OrderStatus.PREPARING}});
                if (!prepared) {
                    const reservations = await tx.orderItem.groupBy({
                        by: ['menuItemId'], where: {orderId, reservedStock: {gt: 0}},
                        _sum: {reservedStock: true}, orderBy: {menuItemId: 'asc'},
                    });
                    for (const reservation of reservations) {
                        await tx.$executeRaw`UPDATE "MenuItem"
                            SET "isAvailable" = ("isAvailable" OR "stockCount" = 0),
                                "stockCount" = "stockCount" + ${reservation._sum.reservedStock}, "updatedAt" = NOW()
                            WHERE id = ${reservation.menuItemId}::uuid AND "venueId" = ${venueId}::uuid AND "stockCount" IS NOT NULL`;
                    }
                }
            }
            return {order: updated, changed: true};
        });
        if (!result.changed) return result.order;
        this.gateway.emitOrderEvent(venueId, 'order_updated', result.order);
        if (toStatus === OrderStatus.CANCELLED) await this.menuService.invalidatePublicMenuCache(venueId);
        return result.order;
    }

    async listForTable(venueId: string, tableId: string, take = 100, skip = 0) {
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.order.findMany({
                where: {venueId, tableId},
                include: {
                    table: {select:{label:true}}, placedBy: {select:{fullName:true,email:true}},
                    items: {include: {menuItem: {include:{tags:{include:{tag:true}}}}, modifiers: {include: {modifierOption: true}}}},
                    statusEvents: {
                        orderBy: {changedAt: 'desc'},
                        take: 1,
                        include: {changedBy: {select: {id: true, email: true, fullName: true}}},
                    },
                },
                orderBy: {createdAt: 'desc'},
                take: Math.min(take, 200),
                skip
            }),
        );
    }

    async submitFeedback(orderId: string, dto: SubmitFeedbackDto) {
        const table = await this.tablesService.resolveByToken(dto.tableToken);
        return this.prisma.withVenueScope(table.venueId, async tx => {
            const visit = await this.tablesService.readVisit(tx, table.id, table.venueId, dto.sessionToken);
            const order = await tx.order.findFirst({where: {id: orderId, sessionId: visit.id, venueId: table.venueId}, select: {status: true}});
            if (!order) throw new NotFoundException('Order not found.');
            if (order.status !== OrderStatus.SERVED) throw new BadRequestException('You can rate your order once it has been served.');
            await tx.orderFeedback.upsert({where: {orderId}, update: {rating: dto.rating, comment: dto.comment},
                create: {orderId, rating: dto.rating, comment: dto.comment}});
            return {received: true};
        });
    }

    /** Public, session-gated view of everything ordered by this table today —
     * "the tab" — grouped by who added each item (section 1: uses the name
     * customers already give when adding to the shared cart). Items with no
     * addedByLabel land in a "Shared" bucket rather than being dropped. */

    async getTableTab(tableToken: string, sessionToken: string) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.readVisit(tx, table.id, table.venueId, sessionToken);
            const orders = await tx.order.findMany({
                where: {
                    venueId: table.venueId,
                    tableId: table.id,
                    sessionId: visit.id,
                    status: {not: 'CANCELLED'}
                },
                include: {items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}}},
                orderBy: {createdAt: 'asc'},
            });

            const byPerson = new Map<string, { label: string; items: any[]; totalCents: number }>();
            let grandTotalCents = 0;

            for (const order of orders) {
                const items = [...order.items].sort((a, b) => a.id.localeCompare(b.id));
                const linesTotal = items.reduce((total, item) => total + item.lineTotalCents, 0);
                let cumulative = 0;
                let allocated = 0;
                for (const item of items) {
                    cumulative += item.lineTotalCents;
                    const target = linesTotal ? Math.round(cumulative * order.totalCents / linesTotal) : 0;
                    const payableCents = target - allocated;
                    allocated = target;
                    const label = item.addedByLabel ?? 'Shared';
                    if (!byPerson.has(label)) byPerson.set(label, {label, items: [], totalCents: 0});
                    const bucket = byPerson.get(label)!;
                    bucket.items.push({
                        name: item.itemName ?? item.menuItem.name,
                        quantity: item.quantity,
                        note: item.note,
                        lineTotalCents: payableCents,
                        modifiers: item.modifiers.map((m) => m.optionName ?? m.modifierOption?.name ?? 'Option'),
                    });
                    bucket.totalCents += payableCents;
                    grandTotalCents += payableCents;
                }
            }

            return {
                orderCount: orders.length,
                byPerson: Array.from(byPerson.values()),
                grandTotalCents,
            };
        });
    }

    async getOneForVenue(venueId: string, orderId: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const order = await tx.order.findUnique({
                where: {id: orderId},
                include: {
                    items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}},
                    table: true
                },
            });
            if (!order || order.venueId !== venueId) throw new NotFoundException('Order not found');
            return order;
        });
    }

    /** Per-guest breakdown for splitting the bill by what each person
     * actually ordered, not evenly (section 2 of the original ask). Reuses
     * the same addedByLabel grouping as getTableTab — "Shared" bucket for
     * anything with no label, since not every group bothers naming who
     * ordered what. */
    async getItemizedBill(tableToken: string, sessionToken: string) {
        const tab = await this.getTableTab(tableToken, sessionToken); // already groups by person + totals

        return {
            byPerson: tab.byPerson.map((p) => ({
                label: p.label,
                totalCents: p.totalCents,
                items: p.items,
            })),
            grandTotalCents: tab.grandTotalCents,
            // Explicit limitation, not a silent gap: shared items (appetizers
            // nobody attributed to a specific person) land in "Shared" and are
            // NOT auto-split across the other buckets — that would require
            // knowing who actually ate them, which this app doesn't track.
            note: 'Items added without a name are grouped as "Shared" and are not automatically divided between guests.',
        };
    }

    async fireCourse(venueId: string, orderId: string, courseNumber: number, userId: string, role: string) {
        const result = await this.prisma.withVenueScope(venueId, async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId}::uuid AND "venueId" = ${venueId}::uuid FOR UPDATE`;
            const order = await tx.order.findUnique({ where: { id: orderId } });
            if (!order || order.venueId !== venueId) throw new NotFoundException('Order not found');

            if (!['OWNER','MANAGER'].includes(role)) {
                const claim = await tx.staffTableAssignment.findFirst({where: {venueId, tableId: order.tableId, userId}});
                if (role !== 'STAFF' || !claim) throw new ForbiddenException('Firing a course requires your table claim.');
            }
            if (order.status === 'SERVED' || order.status === 'CANCELLED') throw new BadRequestException('This ticket is closed.');
            if (!Number.isInteger(courseNumber) || !await tx.orderItem.count({where: {orderId, courseNumber}})) throw new BadRequestException('Unknown course.');
            if (order.firedCourseNumbers.includes(courseNumber)) return {order, changed: false}; // already fired — idempotent

            const updated = await tx.order.update({
                where: { id: orderId },
                data: { version: {increment: 1}, firedCourseNumbers: [...order.firedCourseNumbers, courseNumber] },
                include: {
                    items: { include: { menuItem: true, modifiers: { include: { modifierOption: true } } } },
                    table: true,
                    statusEvents: { orderBy: { changedAt: 'desc' }, take: 1, include: { changedBy: {select: {fullName: true, email: true}} } },
                },
            });
            return {order: updated, changed: true};
        });
        if (result.changed) this.gateway.emitOrderEvent(venueId, 'order_updated', result.order);
        return result.order;
    }
    /** Staff-initiated order — a waiter taking a table's order verbally,
     * without the customer's phone/QR flow at all. Shares all pricing/stock/
     * availability/tax logic with the customer path via
     * buildOrderFromItems() below, so the two entry points can never
     * silently diverge on how a total gets calculated. Unlike placeOrder,
     * there's no shared cart to clear and no session to validate — the
     * table is picked directly, and the acting staff member is attributed
     * on the order for accountability. */
    async placeOrderAsStaff(venueId: string, dto: StaffPlaceOrderDto, staffUserId: string) {
        const {order, stockChanged, replay} = await this.prisma.withVenueScope(venueId, async (tx) => {
            const table = await tx.table.findUnique({ where: { id: dto.tableId } });
            if (!table || table.venueId !== venueId) throw new NotFoundException('Table not found');
            if (!table.isActive) throw new BadRequestException('This table is not active.');

            const visit = await this.tablesService.getOrCreateSession(table.id, venueId, tx);
            const signature = this.checkoutSignature([visit.id, staffUserId, dto.customerName, dto.note,
                dto.items.map(item => [item.menuItemId, item.quantity, item.note, item.modifiers.map(m => m.modifierOptionId)])]);
            const previous = await tx.order.findUnique({where: {venueId_checkoutKey: {venueId, checkoutKey: dto.checkoutKey}}, include: statusTicket});
            if (previous) {
                if (previous.checkoutSignature !== signature) throw new ConflictException('This checkout key belongs to a different order.');
                return {order: previous, stockChanged: false, replay: true};
            }
            const created = await this.buildAndCreateOrder(tx, venueId, table.id, dto.items, {
                checkoutKey: dto.checkoutKey, signature,
                sessionId: visit.id,
                customerName: dto.customerName,
                note: dto.note,
                placedByUserId: staffUserId,
            });
            return {...created, replay: false};
        });
        if (replay) return order;
        this.gateway.emitOrderEvent(venueId, 'order_created', order);
        if (stockChanged) await this.menuService.invalidatePublicMenuCache(venueId);
        return order;
    }

    /** The single place order pricing/availability/stock/tax logic lives —
     * called by both the customer QR flow (placeOrder) and the staff-taken
     * flow (placeOrderAsStaff) so neither can drift from the other. */

    private async buildAndCreateOrder(
        tx: any,
        venueId: string,
        tableId: string,
        itemsInput: { menuItemId: string; quantity: number; note?: string; modifiers: { modifierOptionId: string }[]; addedByLabel?: string }[],
        extras: {
            checkoutKey: string;
            signature: string;
            sessionId: string;
            customerName?: string;
            customerPhone?: string;
            note?: string;
            placedByUserId?: string;
            locationFlagged?: boolean;
        },
    ) {
        if (!itemsInput.length || itemsInput.length > MAX_LINES) throw new BadRequestException('Order has too many or too few lines.');
        if (itemsInput.some(line => !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY)) {
            throw new BadRequestException('Order quantity is outside the supported range.');
        }
        const venueTax = await tx.venue.findUniqueOrThrow({ where: { id: venueId }, select: { timezone: true, currency: true, taxRatePercent: true, taxInclusive: true } });
        const menuItemIds = itemsInput.map((i) => i.menuItemId);
        const menuItems = await tx.menuItem.findMany({
            where: { id: { in: menuItemIds }, venueId },
            include: {category: {select: {station: true}}, modifierGroups: { include: { options: true } } },
        });
        const menuItemsById = new Map(menuItems.map((m: any) => [m.id, m]));

        const demand = new Map<string, number>();
        for (const line of itemsInput) {
            demand.set(line.menuItemId, (demand.get(line.menuItemId) ?? 0) + line.quantity);
        }
        let stockChanged = false;
        for (const id of [...demand.keys()].sort()) {
            const item: any = menuItemsById.get(id);
            const quantity = demand.get(id)!;
            let available = item?.isAvailable && !item.takeawayOnly && availableAt(item.availableFrom, item.availableTo, venueTax.timezone);
            if (available && item.stockCount != null) {
                const reserved = await tx.menuItem.updateMany({
                    where: {id, venueId, isAvailable: true, stockCount: {gte: quantity}},
                    data: {stockCount: {decrement: quantity}},
                });
                available = reserved.count === 1;
                if (available) {
                    stockChanged = true;
                    await tx.menuItem.updateMany({where: {id, venueId, stockCount: 0}, data: {isAvailable: false}});
                }
            }
            if (!available) throw new BadRequestException({
                message: 'Some items are no longer available.',
                unavailableMenuItemIds: [id],
            });
        }

        let totalCents = 0;
        const itemsData = itemsInput.map((input) => {
            const menuItem: any = menuItemsById.get(input.menuItemId);
            const chosen = selectOptions(menuItem.modifierGroups, input.modifiers.map(modifier => modifier.modifierOptionId));
            const modifierDelta = chosen.reduce((sum: number, o: any) => sum + o.priceDeltaCents, 0);
            const unitPriceCents = checkedCents(menuItem.priceCents + modifierDelta);
            const lineTotalCents = checkedCents(unitPriceCents * input.quantity);
            totalCents = checkedCents(totalCents + lineTotalCents);

            return {
                menuItemId: menuItem.id,
                itemName: menuItem.name, stationName: (menuItem.category?.station ?? 'kitchen').toLowerCase(),
                courseNumber: menuItem.courseNumber,
                reservedStock: menuItem.stockCount == null ? 0 : input.quantity,
                quantity: input.quantity,
                note: input.note,
                addedByLabel: input.addedByLabel,
                unitPriceCents,
                lineTotalCents,
                modifiers: { create: chosen.map((o: any) => ({ modifierOptionId: o.id, optionName: o.name, priceDeltaCents: o.priceDeltaCents })) },
            };
        });

        let subtotalCents = totalCents;
        let taxCents = 0;
        if (venueTax.taxRatePercent != null) {
            if (venueTax.taxInclusive) {
                taxCents = Math.round(totalCents - totalCents / (1 + venueTax.taxRatePercent / 100));
                subtotalCents = totalCents - taxCents;
            } else {
                taxCents = Math.round(totalCents * (venueTax.taxRatePercent / 100));
                totalCents = checkedCents(totalCents + taxCents);
            }
        }

        const createdAt = new Date();
        const startOfDay = venueDate(venueTax.timezone, createdAt);
        await tx.$executeRaw`
      INSERT INTO "DailyOrderCounter" ("venueId", "day", "lastValue")
      VALUES (${venueId}, ${startOfDay}, 1)
      ON CONFLICT ("venueId", "day")
      DO UPDATE SET "lastValue" = "DailyOrderCounter"."lastValue" + 1
    `;
        const counterRow = await tx.dailyOrderCounter.findUniqueOrThrow({ where: { venueId_day: { venueId, day: startOfDay } } });

        const order = await tx.order.create({
            data: {
                venueId,
                tableId,
                dailyNumber: counterRow.lastValue, businessDate: startOfDay, createdAt,
                checkoutKey: extras.checkoutKey, checkoutSignature: extras.signature,
                sessionId: extras.sessionId,
                currency: venueTax.currency,
                customerName: extras.customerName,
                customerPhone: extras.customerPhone,
                note: extras.note,
                placedByUserId: extras.placedByUserId, // null for customer-placed orders
                locationFlagged: extras.locationFlagged ?? false,
                subtotalCents,
                taxCents,
                totalCents,
                status: OrderStatus.RECEIVED,
                items: { create: itemsData },
                statusEvents: { create: { status: OrderStatus.RECEIVED, changedByUserId: extras.placedByUserId } },
            },
            include: {
                items: {include: {menuItem: {include: {category: true}}, modifiers: {include: {modifierOption: true}}}},
                table: true,
                statusEvents: {orderBy: {changedAt: 'desc'}, take: 1, include: {changedBy: {select: {fullName: true, email: true}}}},
            },
        });

        await this.printer.enqueue(tx, venueId, order.id);
        return { order, stockChanged };
    }

    private checkoutSignature(fields: unknown[]) {
        return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
    }

    private distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371000;
        const toRad = (d: number) => (d * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
