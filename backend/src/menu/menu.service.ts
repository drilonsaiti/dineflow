import {venueDate,localMidnight} from '../common/venue-day';
import {availableAt} from './order-selection';
import {Prisma} from '@prisma/client';
import {BadRequestException, Inject, Injectable, NotFoundException} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service';
import {CreateCategoryDto, UpdateCategoryDto} from './dto/category.dto';
import {CreateMenuItemDto, ReorderDto, UpdateMenuItemDto} from './dto/menu-item.dto';
import {CreateTagDto} from './dto/tag.dto';
import {CACHE_MANAGER} from '@nestjs/cache-manager';
import {Cache} from 'cache-manager';

import {MENU_LANGUAGES, menuLanguage} from './menu-languages';

const ITEM_INCLUDE = {
    tags: {include: {tag: true}},
    modifierGroups: {include: {options: true}, orderBy: {displayOrder: 'asc' as const}},
};

@Injectable()
export class MenuService {
    constructor(
        private readonly prisma: PrismaService,
        @Inject(CACHE_MANAGER) private readonly cache: Cache,
    ) {
    }

    // ---------- Categories ----------

    listCategories(venueId: string) {
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.menuCategory.findMany({
                where: {venueId},
                include: {
                    items: {
                        include: {
                            tags: {include: {tag: true}},
                            modifierGroups: {
                                include: {options: true},
                                orderBy: {displayOrder: 'asc'},
                            },
                        },
                        orderBy: {displayOrder: 'asc'},
                    },
                },
                orderBy: {displayOrder: 'asc'},
            }),
        );
    }

    async createCategory(venueId: string, dto: CreateCategoryDto) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const maxOrder = await tx.menuCategory.aggregate({
                where: {venueId},
                _max: {displayOrder: true},
            });
            await this.invalidatePublicMenuCache(venueId);
            return tx.menuCategory.create({
                data: {
                    venueId,
                    name: dto.name,
                    description: dto.description,
                    station: dto.station,
                    displayOrder: dto.displayOrder ?? (maxOrder._max.displayOrder ?? -1) + 1,
                },
            });
        });
    }

    async updateCategory(venueId: string, categoryId: string, dto: UpdateCategoryDto) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await this.assertCategoryInVenue(tx, venueId, categoryId);
            await this.invalidatePublicMenuCache(venueId);
            return tx.menuCategory.update({where: {id: categoryId}, data: dto});
        });
    }

    async deleteCategory(venueId: string, categoryId: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await this.assertCategoryInVenue(tx, venueId, categoryId);
            // Blocked by FK if items still reference it — caller should move/delete
            // items first; we don't cascade-delete menu items from a category
            // deletion, that's too destructive for a misclick.
            await this.invalidatePublicMenuCache(venueId);
            return tx.menuCategory.delete({where: {id: categoryId}});
        });
    }

    async reorderCategories(venueId: string, dto: ReorderDto) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await Promise.all(
                dto.orderedIds.map((id, index) =>
                    tx.menuCategory.updateMany({
                        where: {id, venueId},
                        data: {displayOrder: index},
                    }),
                ),
            );
            await this.invalidatePublicMenuCache(venueId);
            return {ok: true};
        });
    }

    private async assertCategoryInVenue(tx: any, venueId: string, categoryId: string) {
        const category = await tx.menuCategory.findUnique({where: {id: categoryId}});
        if (!category || category.venueId !== venueId) {
            throw new NotFoundException('Category not found');
        }
    }

    // ---------- Menu items ----------

    private async checkTags(tx: Prisma.TransactionClient, venueId: string, ids?: string[]) {
        if (!ids?.length) return;
        const count = await tx.tag.count({where: {venueId, id: {in: ids}}});
        if (count !== ids.length) throw new BadRequestException('Choose unique tags from this venue.');
    }

    async createItem(venueId: string, dto: CreateMenuItemDto) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await this.assertCategoryInVenue(tx, venueId, dto.categoryId);
            await this.checkTags(tx, venueId, dto.tagIds);

            const item = await tx.menuItem.create({
                data: {
                    venueId,
                    categoryId: dto.categoryId,
                    name: dto.name,
                    description: dto.description,
                    photoUrl: dto.photoUrl,
                    priceCents: dto.priceCents,
                    isAvailable: dto.isAvailable ?? true,
                    displayOrder: dto.displayOrder ?? 0,
                    dineInOnly: dto.dineInOnly ?? false,
                    takeawayOnly: dto.takeawayOnly ?? false,
                    isChefRecommendation: dto.isChefRecommendation ?? false,
                    tags: dto.tagIds ? {create: dto.tagIds.map((tagId) => ({tagId}))} : undefined,
                    stockCount: dto.stockCount,
                    lowStockThreshold: dto.lowStockThreshold,
                    translations: dto.translations,
                    courseNumber: dto.courseNumber ?? 1
                },
            });

            if (dto.modifierGroups?.length) {
                await this.replaceModifierGroups(tx, item.id, dto.modifierGroups);
            }
            await this.invalidatePublicMenuCache(venueId);
            return tx.menuItem.findUnique({where: {id: item.id}, include: ITEM_INCLUDE});
        });
    }

    async updateItem(venueId: string, itemId: string, dto: UpdateMenuItemDto) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await this.assertItemInVenue(tx, venueId, itemId);
            if (dto.categoryId) await this.assertCategoryInVenue(tx, venueId, dto.categoryId);

            await tx.menuItem.update({
                where: {id: itemId},
                data: {
                    categoryId: dto.categoryId,
                    name: dto.name,
                    description: dto.description,
                    photoUrl: dto.photoUrl,
                    priceCents: dto.priceCents,
                    isAvailable: dto.isAvailable,
                    displayOrder: dto.displayOrder,
                    dineInOnly: dto.dineInOnly,
                    takeawayOnly: dto.takeawayOnly,
                    isChefRecommendation: dto.isChefRecommendation,
                    stockCount: dto.stockCount,
                    lowStockThreshold: dto.lowStockThreshold,
                    translations: dto.translations,
                    courseNumber: dto.courseNumber
                },
            });

            if (dto.tagIds) {
                await this.checkTags(tx, venueId, dto.tagIds);
                await tx.menuItemTag.deleteMany({where: {menuItemId: itemId}});
                await tx.menuItemTag.createMany({
                    data: dto.tagIds.map((tagId) => ({menuItemId: itemId, tagId})),
                });
            }

            if (dto.modifierGroups) {
                await this.replaceModifierGroups(tx, itemId, dto.modifierGroups);
            }
            await this.invalidatePublicMenuCache(venueId);
            return tx.menuItem.findUnique({where: {id: itemId}, include: ITEM_INCLUDE});
        });
    }

    /** The one-tap "86 it" toggle from section 5 — instantly hides/shows the
     * item on the customer menu. Kept as its own endpoint so staff don't need
     * the full update payload just to flip availability mid-service. */
    async setAvailability(venueId: string, itemId: string, isAvailable: boolean) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await this.assertItemInVenue(tx, venueId, itemId);
            const item = await tx.menuItem.update({where: {id: itemId}, data: {isAvailable}});
            await this.invalidatePublicMenuCache(venueId);
            return item;
        });
    }

    async deleteItem(venueId: string, itemId: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await this.assertItemInVenue(tx, venueId, itemId);
            // Menu items referenced by past OrderItems can't be hard-deleted
            // without destroying order history (section 8) — Prisma's FK will
            // reject this if the item has ever been ordered. Prefer
            // setAvailability(false) for "retire this item" in the UI; this
            // delete is really only for items created by mistake, never ordered.
            await this.invalidatePublicMenuCache(venueId);
            return tx.menuItem.delete({where: {id: itemId}});
        });
    }

    async reorderItems(venueId: string, dto: ReorderDto) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            await Promise.all(
                dto.orderedIds.map((id, index) =>
                    tx.menuItem.updateMany({where: {id, venueId}, data: {displayOrder: index}}),
                ),
            );
            await this.invalidatePublicMenuCache(venueId);
            return {ok: true};
        });
    }

    private async assertItemInVenue(tx: any, venueId: string, itemId: string) {
        const item = await tx.menuItem.findUnique({where: {id: itemId}});
        if (!item || item.venueId !== venueId) {
            throw new NotFoundException('Menu item not found');
        }
    }

    /** Replace-in-place strategy: delete all existing groups (cascades to
     * options) and recreate from the submitted tree. Simpler and safer than
     * diffing individual options against a live menu, at the cost of
     * modifier option ids changing on every edit — acceptable since
     * OrderItemModifier snapshots price/name at order time and doesn't
     * depend on the option id surviving. */
    private async replaceModifierGroups(tx: any, itemId: string, groups: any[]) {
        await tx.modifierGroup.deleteMany({where: {menuItemId: itemId}});
        for (const [index, group] of groups.entries()) {
            await tx.modifierGroup.create({
                data: {
                    menuItemId: itemId,
                    name: group.name,
                    isRequired: group.isRequired,
                    minSelect: group.minSelect,
                    maxSelect: group.maxSelect,
                    displayOrder: group.displayOrder ?? index,
                    options: {
                        create: group.options.map((o: any, i: number) => ({
                            name: o.name,
                            priceDeltaCents: o.priceDeltaCents,
                            displayOrder: o.displayOrder ?? i,
                        })),
                    },
                },
            });
        }
    }

    // ---------- Tags ----------

    listTags(venueId: string) {
        return this.prisma.withVenueScope(venueId, (tx) => tx.tag.findMany({where: {venueId}}));
    }

    async createTag(venueId: string, dto: CreateTagDto) {
        await this.invalidatePublicMenuCache(venueId);
        return this.prisma.withVenueScope(venueId, (tx) =>
            tx.tag.create({data: {venueId, label: dto.label, kind: dto.kind ?? 'dietary'}}),
        );
    }

    async deleteTag(venueId: string, tagId: string) {
        return this.prisma.withVenueScope(venueId, async (tx) => {
            const tag = await tx.tag.findUnique({where: {id: tagId}});
            if (!tag || tag.venueId !== venueId) throw new NotFoundException('Tag not found');
            await this.invalidatePublicMenuCache(venueId);
            return tx.tag.delete({where: {id: tagId}});
        });
    }

    // ---------- Public (customer-facing menu read) ----------

    /** Used by the public /r/:slug page — no auth, but still fully scoped to
     * one venue's data by construction (only that venue's categories/items
     * are ever queried), and only ever returns available items' visibility
     * flag as-is so the frontend can grey out unavailable items. */
    async getPublicMenu(venueSlug: string, requestedLang?: string) {
        const lang = menuLanguage(requestedLang);
        const cacheKey = `public-menu:${venueSlug}:${lang ?? 'default'}`;
        const cached = await this.cache.get(cacheKey);
        if (cached) return cached;

        const venue = await this.prisma.venue.findUnique({where: {slug: venueSlug}, select: {id: true, slug: true, name: true, currency: true, timezone: true, logoUrl: true, brandColor: true, taxInclusive: true, taxRatePercent: true, supportedLanguages: true}});
        if (!venue) throw new NotFoundException('Venue not found');

        const result = await this.prisma.withVenueScope(venue.id, async (tx) => {
            const startOfDay = localMidnight(venueDate(venue.timezone), venue.timezone);
            const categories = await tx.menuCategory.findMany({
                where: { venueId: venue.id },
                orderBy: { displayOrder: 'asc' },
                include: { items: { orderBy: { displayOrder: 'asc' }, include: ITEM_INCLUDE } },
            });
            const [orderCounts, totalOrdersToday] = await Promise.all([tx.orderItem.groupBy({
                by: ['menuItemId'],
                where: {order: {venueId: venue.id, createdAt: {gte: startOfDay}, status: {not: 'CANCELLED'}}},
                _sum: {quantity: true},
            }), tx.order.count({where: {venueId: venue.id, createdAt: {gte: startOfDay}, status: {not: 'CANCELLED'}}})]);
            const orderCountByItem = new Map(orderCounts.map((row) => [row.menuItemId, row._sum.quantity ?? 0]));
            return {venue, categories, orderCountByItem, totalOrdersToday};
        });

        const translateTo = lang && venue.supportedLanguages.includes(lang) ? lang : undefined;
        for (const category of result.categories) {
            this.applyTranslation(category, translateTo);
            for (const item of category.items as any[]) {
                this.applyTranslation(item, translateTo);
                item.isAvailable = item.isAvailable && !item.takeawayOnly && availableAt(item.availableFrom, item.availableTo, venue.timezone);
                item.isRecommended = item.isChefRecommendation;
                item.orderCountToday = result.orderCountByItem.get(item.id) ?? 0;
            }
        }

        const publicResult = {venue: result.venue, categories: result.categories, totalOrdersToday: result.totalOrdersToday};
        await this.cache.set(cacheKey, publicResult, 15_000);
        return publicResult;
    }


    async invalidatePublicMenuCache(venueId: string) {
        const venue = await this.prisma.venue.findUnique({
            where: {id: venueId},
            select: {
                slug: true,
                supportedLanguages: true,
            },
        });

        if (!venue) return;

        // Every key getPublicMenu can create for this slug: the default plus
        // each known language code (not only the venue's own, since a guest
        // may ask for any known code and get the default text under it).
        await Promise.all(['default', ...MENU_LANGUAGES].map(code => this.cache.del(`public-menu:${venue.slug}:${code}`)));
    }

    /** Overlays a translated name/description onto the object if the venue
     * has one for the requested language — falls back to the default
     * name/description silently rather than showing an empty field when a
     * translation is missing for one item. */
    private applyTranslation(entity: any, lang?: string) {
        if (!lang || !entity.translations) return;
        const translations = entity.translations as Record<string, { name?: string; description?: string }>;
        if (!Object.prototype.hasOwnProperty.call(translations, lang)) return;
        const t = translations[lang];
        if (t?.name) entity.name = t.name;
        if (t?.description) entity.description = t.description;
    }
}
