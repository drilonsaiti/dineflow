export const filters = ['All', 'Dine in', 'Pick up', 'Delivery', 'Online', 'Delayed'] as const;
export type TicketFilter = typeof filters[number];
/** Their names in i18n/admin, under "orders". */
export const FILTER_KEYS: Record<TicketFilter, string> = {All: 'all', 'Dine in': 'dineIn', 'Pick up': 'pickUp', Delivery: 'delivery', Online: 'online', Delayed: 'delayed'};
export type TicketType = Exclude<TicketFilter, 'All' | 'Delayed'>;
export interface TicketLine {
    id: string; quantity: number; itemName?: string | null; stationName?: string | null; completedAt?: string | null;
    voidedAt?: string | null; voidReason?: string | null;
    courseNumber: number; note: string | null;
    menuItem: {name: string; tags?: {tag: {label: string; kind: string}}[]};
    modifiers: {optionName?: string | null; modifierOption?: {name: string} | null}[];
}
export interface StaffOrder {
    id: string; dailyNumber: number; version: number; tableId: string; table: {label: string};
    status: 'RECEIVED' | 'VIEWED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
    createdAt: string; businessDate?: string | null; totalCents: number; currency: string | null;
    note: string | null; customerName: string | null; customerPhone?: string | null; sessionId?: string | null; items: TicketLine[]; firedCourseNumbers: number[];
    locationFlagged?: boolean; statusEvents?: {changedAt: string}[];
    placedBy?: {fullName: string | null; email?: string} | null; orderType?: TicketType;
}

export function ticketAge(order: Pick<StaffOrder,'status'|'createdAt'>, now: number, threshold: number) {
    const seconds = Math.max(0, Math.floor((now - Date.parse(order.createdAt)) / 1000));
    const cooking = ['RECEIVED','VIEWED','PREPARING'].includes(order.status);
    const level = cooking && seconds >= threshold * 60 ? 'delayed' : cooking && seconds >= threshold * 45 ? 'warning' : 'normal';
    return {text: String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0'), level};
}
export function ticketTabs(orders: StaffOrder[], active: TicketFilter, now: number, threshold: number) {
    const counts: Record<TicketFilter,number> = {All:0,'Dine in':0,'Pick up':0,Delivery:0,Online:0,Delayed:0};
    const visible = orders.filter(order => {
        const type=order.orderType ?? 'Dine in';
        const delayed=ticketAge(order,now,threshold).level==='delayed';
        counts.All++; counts[type]++; if(delayed) counts.Delayed++;
        return active==='All' || active===type || (active==='Delayed' && delayed);
    });
    return {visible,counts};
}
/** Pick up, delivery and online tabs only appear once such a ticket exists; a
 * restaurant that only serves tables never sees three tabs stuck at zero. */
export function shownFilters(orders: StaffOrder[], active: TicketFilter): TicketFilter[] {
    const types = orders.some(order => (order.orderType ?? 'Dine in') !== 'Dine in');
    return filters.filter(filter => types || filter === 'All' || filter === 'Delayed' || filter === active);
}
export const DIET_KEYS: Record<string, string> = {Vegetarian: 'vegetarian', 'Non-vegetarian': 'nonVegetarian', 'Dietary status unknown': 'dietUnknown'};
export function lineInfo(line: TicketLine) {
    const variants = line.modifiers.map(m=>m.optionName ?? m.modifierOption?.name).filter(Boolean);
    const tags = line.menuItem.tags?.filter(t=>t.tag.kind==='dietary').map(t=>t.tag.label.trim().toLowerCase()) ?? [];
    const diet = tags.includes('non-vegetarian') ? 'Non-vegetarian' : tags.some(t=>['vegetarian','vegan'].includes(t)) ? 'Vegetarian' : 'Dietary status unknown';
    return {name:line.itemName ?? line.menuItem.name,variant:variants.join(', '),diet};
}
export function readyToDispatch(order: StaffOrder) {
    return order.status === 'READY' && order.items.length > 0 && order.items.every(i=>Boolean(i.completedAt));
}
