'use client';

import {useEffect, useState} from 'react';
import {X} from 'lucide-react';
import {elapsedMinutes, formatElapsed} from '@/lib/elapsed';
import {StaffOrder} from "@/app/admin/[venueId]/dashboard/page";
import {formatCents} from '@/lib/money';
import {NEXT, PREV} from '@/lib/order-transitions';
import {useFireCourse} from "@/hooks/useOrders";

export function OrderCard({
                              order,
                              currency,
                              lateThresholdMinutes,
                              onAdvance,
                              onCancel,
                              onFireCourse,
                              canServe = false, canPrepare = false,
                          }: {
    order: StaffOrder;
    currency: string;
    lateThresholdMinutes: number;
    onAdvance: (toStatus: any) => void;
    onCancel?: () => void;
    onFireCourse?: (courseNumber: number) => void;
    canServe?: boolean; canPrepare?: boolean;
}) {
    // Re-render every 30s so elapsed time and the "late" flag stay accurate
    // without needing a new order event.
    const [, forceTick] = useState(0);

    useEffect(() => {
        const id = setInterval(() => forceTick((n) => n + 1), 30000);
        return () => clearInterval(id);
    }, []);

    const isLate = elapsedMinutes(order.createdAt) >= lateThresholdMinutes;
    const next = NEXT[order.status];
    const prev = PREV[order.status];


    const courseNumbers = Array.from(
        new Set(
            order.items.map(
                (item) => item.courseNumber ?? 1,
            ),
        ),
    ).sort((a, b) => a - b);

    const fired = order.firedCourseNumbers ?? [];

    return (
        <div
            className={`rounded-xl border p-4 shadow-sm transition-shadow hover:shadow-md ${
                isLate
                    ? 'border-error/40 bg-error/[0.06] dark:border-error/40 dark:bg-error/[0.09]'
                    : 'border-hairline bg-canvas dark:border-white/[0.09] dark:bg-[#20231d]'
            }`}
        >
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className="text-lg font-bold tracking-tight text-ink dark:text-white">
                        #{order.dailyNumber}
                    </span>

                    {order.locationFlagged && (
                        <span className="text-xs text-amber-400">
                            ⚠ Off-site?
                        </span>
                    )}

                    <span className="text-xs font-medium text-muted">
                        {formatCents(order.totalCents, order.currency ?? currency)}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <span
                        className={`text-sm font-medium ${
                            isLate ? 'text-error' : 'text-muted'
                        }`}
                    >
                        {formatElapsed(order.createdAt)}
                    </span>

                    {onCancel && <button
                        onClick={onCancel}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-soft transition hover:bg-error/10 hover:text-error"
                        aria-label="Cancel order"
                    >
                        <X className="h-4 w-4" aria-hidden />
                    </button>}
                </div>
            </div>

            <p className="mt-1 text-sm font-semibold text-body dark:text-gray-200">
                {order.table.label}
                {order.customerName ? ` · ${order.customerName}` : ''}
            </p>

            {order.statusEvents?.[0]?.changedBy && (
                <p className="mt-1 text-[11px] text-muted-soft">
                    last updated by{' '}
                    {order.statusEvents[0].changedBy.fullName ??
                        order.statusEvents[0].changedBy.email}
                </p>
            )}

            <div className="mt-3 space-y-3 border-t border-hairline-soft pt-3 dark:border-white/[0.07]">
                {order.note && <p>{order.note}</p>}
            {courseNumbers.map((course) => {
                    // Single-course orders don't need pacing controls.
                    const isFired =
                        fired.includes(course) ||
                        courseNumbers.length === 1;

                    const courseItems = order.items.filter(
                        (item) =>
                            (item.courseNumber ?? 1) === course,
                    );

                    return (
                        <div
                            key={course}
                            className={!isFired ? 'opacity-50' : ''}
                        >
                            {courseNumbers.length > 1 && (
                                <p className="mb-1 text-xs font-semibold text-gray-400">
                                    Course {course}
                                    {!isFired && ' · Held'}
                                </p>
                            )}

                            <ul className="space-y-1.5 text-sm leading-5">
                                {courseItems.map((item) => (
                                    <li key={item.id}>
                                        <span className="font-medium text-ink dark:text-white">
                                            {item.quantity}×{' '}
                                            {item.menuItem?.name ?? ''}
                                        </span>

                                        {item.modifiers.length > 0 && (
                                            <span className="text-muted">
                                                {' '}
                                                (
                                                {item.modifiers
                                                    .map(
                                                        (m) =>
                                                            m.optionName ?? m.modifierOption?.name,
                                                    )
                                                    .filter(Boolean)
                                                    .join(', ')}
                                                )
                                            </span>
                                        )}

                                        {item.note && (
                                            <div className="text-xs text-warning">
                                                Note: {item.note}
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>

                            {!isFired && onFireCourse && (
                                <button onClick={() => onFireCourse(course)} className="mt-1 min-h-[36px] rounded-md border border-amber-600 px-2 text-xs text-amber-400">
                                    Fire course {course}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="mt-3 flex gap-2">
                {prev && canPrepare && (
                    <button
                        onClick={() => onAdvance(prev)}
                        className="btn-secondary flex-1 text-sm"
                    >
                        ← Back
                    </button>
                )}

                {next && (next === 'SERVED' ? canServe : canPrepare) && (
                    <button
                        onClick={() => onAdvance(next)}
                        disabled={next === 'SERVED' && !canServe}
                        title={
                            next === 'SERVED' && !canServe
                                ? 'Claim this table to mark it served'
                                : undefined
                        }
                        className="btn-primary min-h-[44px] flex-[2] text-sm"
                    >
                        {next === 'VIEWED' && 'Mark seen →'}
                        {next === 'PREPARING' && 'Start preparing →'}
                        {next === 'READY' && 'Mark ready →'}
                        {next === 'SERVED' && 'Mark served ✓'}
                    </button>
                )}
            </div>
        </div>
    );
}
