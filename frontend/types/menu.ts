import {Tag} from "@/types/tag";
import {ModifierGroup} from "@/types/modifier";

export interface MenuItem {
    id: string;
    categoryId: string;
    name: string;
    description: string | null;
    photoUrl: string | null;
    priceCents: number;
    isAvailable: boolean;
    isChefRecommendation?: boolean;
    displayOrder: number;
    tags: { tag: Tag }[];
    modifierGroups: ModifierGroup[];
    stockCount: number | null;
    lowStockThreshold: number | null;
    availableFrom?: string | null;
    availableTo?: string | null;
    /** Set while a dish is sold out for today only. */
    backAt?: string | null;
    translations: {};
}

export interface MenuCategory {
    id: string;
    name: string;
    description: string | null;
    displayOrder: number;
    station?: string | null;
    items: MenuItem[];
}

export interface PublicMenu {
    venue: {
        name: string;
        currency: string;
    };
    categories: {
        id: string;
        name: string;
        description: string | null;
        items: PublicMenuItem[];
    }[];
}

export interface PublicMenuItem {
    id: string;
    name: string;
    description: string | null;
    photoUrl: string | null;
    priceCents: number;
    isAvailable: boolean;
    isRecommended: boolean;
    /** 1 for the most ordered dish today; null for the rest. */
    popularRank: number | null;
    availableTo: string | null;
    stockCount: number | null;

    tags: {
        tag: {
            id: string;
            label: string;
            kind: string;
        };
    }[];

    modifierGroups: {
        id: string;
        name: string;
        isRequired: boolean;
        minSelect: number;
        maxSelect: number;
        options: {
            id: string;
            name: string;
            priceDeltaCents: number;
        }[];
    }[];
}
