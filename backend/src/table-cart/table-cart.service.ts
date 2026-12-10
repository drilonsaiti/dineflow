import {availableAt, checkedCents, MAX_LINES, selectOptions} from '../menu/order-selection';
import {cartVersion} from './cart-version';
import {BadRequestException, Injectable, NotFoundException} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service';
import {TablesService} from '../tables/tables.service';
import {AddCartItemDto, UpdateCartItemDto} from './dto/table-cart.dto';

@Injectable()
export class TableCartService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly tablesService: TablesService,
    ) {
    }

    /** Resolves current display prices fresh on every read — deliberately not
     * cached on the cart item itself, since a menu price can change mid-shift
     * and the cart should always show what checkout will actually charge. */
    async list(tableToken: string, sessionToken: string) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, sessionToken);
            const items = await tx.tableCartItem.findMany({
                where: {tableId: table.id, sessionId: visit.id},
                orderBy: {createdAt: 'asc'},
            });
            if (items.length === 0) return [];

            const menuItems = await tx.menuItem.findMany({
                where: {id: {in: items.map((i) => i.menuItemId)}},
                include: {modifierGroups: {include: {options: true}}},
            });
            const menuItemsById = new Map(menuItems.map((m) => [m.id, m]));

            const version = cartVersion(items);
            return items.map((item) => {
                const menuItem = menuItemsById.get(item.menuItemId);
                const allOptions = menuItem?.modifierGroups.flatMap((g) => g.options) ?? [];
                const modifiers = item.modifierOptionIds
                    .map((id) => allOptions.find((o) => o.id === id))
                    .filter((o): o is NonNullable<typeof o> => !!o)
                    .map((o) => ({modifierOptionId: o.id, name: o.name, priceDeltaCents: o.priceDeltaCents}));

                const unitPriceCents = (menuItem?.priceCents ?? 0) + modifiers.reduce((s, m) => s + m.priceDeltaCents, 0);

                return {
                    id: item.id,
                    cartVersion: version,
                    menuItemId: item.menuItemId,
                    name: menuItem?.name ?? 'Item no longer on menu',
                    photoUrl: menuItem?.photoUrl ?? null,
                    isAvailable: menuItem?.isAvailable ?? false,
                    quantity: item.quantity,
                    note: item.note,
                    addedByLabel: item.addedByLabel,
                    modifiers,
                    unitPriceCents,
                    lineTotalCents: unitPriceCents * item.quantity,
                };
            });
        });
    }

    async add(dto: AddCartItemDto) {
        const table = await this.tablesService.resolveByToken(dto.tableToken);
        return this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, dto.sessionToken, true);
            const menuItem = await tx.menuItem.findUnique({
                where: {id: dto.menuItemId},
                include: {modifierGroups: {include: {options: true}}},
            });
            if (!menuItem || menuItem.venueId !== table.venueId) {
                throw new NotFoundException('Menu item not found');
            }
            if (!menuItem.isAvailable || menuItem.takeawayOnly || (menuItem.stockCount != null && menuItem.stockCount < dto.quantity) ||
                !availableAt(menuItem.availableFrom, menuItem.availableTo, table.venue.timezone)) throw new BadRequestException('Item is no longer available.');
            const choices = selectOptions(menuItem.modifierGroups, dto.modifierOptionIds);
            checkedCents((menuItem.priceCents + choices.reduce((sum, option) => sum + option.priceDeltaCents, 0)) * dto.quantity);
            if (await tx.tableCartItem.count({where: {sessionId: visit.id}}) >= MAX_LINES) throw new BadRequestException('The table cart is full.');

            return tx.tableCartItem.create({
                data: {
                    venueId: table.venueId,
                    tableId: table.id,
                    sessionId: visit.id,
                    menuItemId: dto.menuItemId,
                    quantity: dto.quantity,
                    note: dto.note,
                    addedByLabel: dto.addedByLabel,
                    modifierOptionIds: dto.modifierOptionIds,
                },
            });
        });
    }

    async update(tableToken: string, itemId: string, sessionToken: string | undefined, dto: UpdateCartItemDto) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, sessionToken, true);
            const item = await tx.tableCartItem.findUnique({where: {id: itemId}});
            if (!item || item.tableId !== table.id || item.sessionId !== visit.id) throw new NotFoundException('Cart item not found');

            if (dto.quantity === 0) {
                await tx.tableCartItem.delete({where: {id: itemId}});
                return {deleted: true};
            }
            return tx.tableCartItem.update({
                where: {id: itemId},
                data: {quantity: dto.quantity, note: dto.note},
            });
        });
    }

    async remove(tableToken: string, itemId: string, sessionToken: string | undefined) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, sessionToken, true);
            const item = await tx.tableCartItem.findUnique({where: {id: itemId}});
            if (!item || item.tableId !== table.id || item.sessionId !== visit.id) throw new NotFoundException('Cart item not found');
            await tx.tableCartItem.delete({where: {id: itemId}});
            return {deleted: true};
        });
    }

    /** Bulk-remove by menuItemId — used when checkout rejects items that went
     * unavailable between add-to-cart and placement (section 18's edge case,
     * now applied to a shared cart instead of per-browser localStorage). */
    async removeByMenuItemIds(tableToken: string, menuItemIds: string[], sessionToken: string | undefined) {
        const table = await this.tablesService.resolveByToken(tableToken);
        return this.prisma.withVenueScope(table.venueId, async (tx) => {
            const visit = await this.tablesService.requireVisit(tx, table.id, table.venueId, sessionToken, true);
            return tx.tableCartItem.deleteMany({where: {tableId: table.id, sessionId: visit.id, menuItemId: {in: menuItemIds}}});
        });
    }
}
