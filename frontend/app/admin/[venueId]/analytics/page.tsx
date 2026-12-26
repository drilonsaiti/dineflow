'use client';

import {use, useState, type ReactNode} from 'react';
import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Download, Star} from 'lucide-react';
import {useTranslations} from 'next-intl';

import {ApiError} from '@/lib/api';
import {useVenueSettings} from '@/hooks/useVenueSettings';
import {useAnalytics} from '@/hooks/useAnalytics';
import {useVenueCurrency} from '@/hooks/useVenueCurrency';
import {useExportOrdersCsv} from '@/hooks/useExportOrdersCsv';
import {formatCents} from '@/lib/money';
import {RequireOwnerOrManager} from '@/components/RequireOwnerOrManager';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/Popover';
import {useTheme} from '@/components/ThemeProvider';

const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** From the first hour with orders to the last. Quiet hours in between stay as
 * real zeros, so lunch and dinner do not run together. */
function fillHours(hours: {hour: number; count: number}[]) {
    const counts = new Map(hours.filter(({count}) => Number(count) > 0).map(({hour, count}) => [Number(hour), Number(count)]));
    if (!counts.size) return [];
    const first = Math.min(...counts.keys());
    const last = Math.max(...counts.keys());
    return Array.from({length: last - first + 1}, (_, i) => ({hour: first + i, count: counts.get(first + i) ?? 0}));
}

export default function AnalyticsPage({params}: {params: Promise<{venueId: string}>}) {
    const t = useTranslations('analytics');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const currency = useVenueCurrency(venueId);
    const {isLoading, summary, avgReady, turnover, bestSellers, busiestTables, busiestHours, feedback, staffPerformance} = useAnalytics(venueId);

    if (isLoading || !summary) return <PageLoading label={t('loadingAnalytics')}/>;

    const money = (cents: number) => formatCents(cents, currency);

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6 lg:p-8">
                <PageHeader title={t('title')} actions={<ExportOrders venueId={venueId}/>}/>

                <dl className="card grid grid-cols-2 gap-px overflow-hidden !border-0 bg-hairline !p-px dark:bg-white/10 lg:grid-cols-4">
                    <Stat label={t('revenueToday')} value={money(summary.revenueTodayCents)}/>
                    <Stat label={t('ordersToday')} value={summary.ordersToday}/>
                    <Stat label={t('revenueWeek')} value={money(summary.revenueThisWeekCents)}/>
                    <Stat label={t('ordersWeek')} value={summary.ordersThisWeek}/>
                </dl>

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
                    <OrdersByHour hours={fillHours(busiestHours)}/>

                    <dl className="card grid content-start !p-0 sm:grid-cols-3 sm:divide-x sm:divide-hairline-soft xl:grid-cols-1 xl:divide-x-0 xl:divide-y dark:sm:divide-white/10">
                        <Service label={t('orderToReady')} value={avgReady?.avgMinutes != null ? tc('min', {count: avgReady.avgMinutes}) : '–'} hint={avgReady?.sampleSize ? t('averageOrders', {count: avgReady.sampleSize}) : t('noFinishedOrders')}/>
                        <Service label={t('timeAtTable')} value={turnover?.avgMinutes != null ? tc('min', {count: turnover.avgMinutes}) : '–'} hint={turnover?.sampleSize ? t('averageVisits', {count: turnover.sampleSize}) : t('noFinishedVisits')}/>
                        <Service label={t('guestRating')} value={feedback?.avgRating ? <>{feedback.avgRating}<span className="text-base font-normal text-muted">{t('ofFive')}</span></> : '–'} hint={feedback?.totalRatings ? t('fromRatings', {count: feedback.totalRatings}) : t('noRatings')}/>
                    </dl>
                </div>

                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                    <Ranking title={t('bestSelling')} rows={bestSellers.map((item: any) => ({key: item.menuItemId, name: item.name, amount: Number(item.quantitySold), text: t('sold', {count: item.quantitySold}), detail: money(item.revenueCents)}))}/>
                    <Ranking title={t('busiestTables')} rows={busiestTables.map((table: any) => ({key: table.tableId, name: table.label, amount: Number(table.orderCount), text: t('orderCount', {count: table.orderCount})}))}/>
                </div>

                <section className="card !p-0">
                    <h2 className="px-4 pb-3 pt-4 text-base sm:px-5">{t('staffActivity')}</h2>
                    {staffPerformance.length === 0 ? <p className="px-4 pb-6 text-sm text-muted sm:px-5">{t('staffActivityText')}</p> :
                        <table className="w-full text-sm">
                            <thead><tr className="border-b border-hairline text-left text-muted dark:border-white/10">
                                <th scope="col" className="py-2 pl-4 font-medium sm:pl-5">{t('name')}</th>
                                <th scope="col" className="px-2 py-2 text-right font-medium">{t('orders')}</th>
                                <th scope="col" className="px-2 py-2 text-right font-medium">{t('sales')}</th>
                                <th scope="col" className="hidden py-2 pl-2 pr-5 text-right font-medium sm:table-cell">{t('statusUpdates')}</th>
                            </tr></thead>
                            <tbody className="divide-y divide-hairline-soft dark:divide-white/[0.07]">{staffPerformance.map((member: any) => <tr key={member.userId} className="text-ink dark:text-white">
                                <th scope="row" className="max-w-0 truncate py-3 pl-4 text-left font-medium sm:pl-5" style={{width: '50%'}}>{member.name}</th>
                                <td className="tnum px-2 py-3 text-right">{member.ordersTaken}</td>
                                <td className="tnum whitespace-nowrap py-3 pl-2 pr-4 text-right sm:pr-2">{money(member.salesCents)}</td>
                                <td className="tnum hidden py-3 pl-2 pr-5 text-right sm:table-cell">{member.orderUpdates}</td>
                            </tr>)}</tbody>
                        </table>}
                </section>

                {feedback?.recent?.length > 0 && <section className="card !p-0">
                    <h2 className="px-4 pb-1 pt-4 text-base sm:px-5">{t('latestFeedback')}</h2>
                    <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">
                        {feedback.recent.map((rating: any, index: number) => <li key={index} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-start sm:gap-5 sm:px-5">
                            <span className="flex shrink-0 items-center gap-3">
                                <span className="flex gap-0.5" role="img" aria-label={t('stars', {rating: rating.rating})}>{[1, 2, 3, 4, 5].map(star => <Star key={star} aria-hidden className={`h-4 w-4 ${star <= rating.rating ? 'fill-current text-warning' : 'text-surface-strong dark:text-white/15'}`}/>)}</span>
                                <span className="text-muted">{t('orderNumber', {number: rating.orderNumber})}</span>
                            </span>
                            {rating.comment && <p className="text-ink dark:text-gray-100">{rating.comment}</p>}
                        </li>)}
                    </ul>
                </section>}
            </div>
        </RequireOwnerOrManager>
    );
}

function Stat({label, value}: {label: string; value: ReactNode}) {
    return <div className="flex flex-col bg-canvas p-4 first:rounded-tl-xl dark:bg-surface-dark-elevated sm:p-5">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="mt-1 text-xl font-semibold text-ink dark:text-white sm:text-2xl">{value}</dd>
    </div>;
}

function Service({label, value, hint}: {label: string; value: ReactNode; hint: string}) {
    return <div className="border-b border-hairline-soft p-4 last:border-b-0 dark:border-white/10 sm:border-b-0 sm:p-5">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="mt-1 text-2xl font-semibold text-ink dark:text-white">{value}</dd>
        <dd className="mt-0.5 text-sm text-muted">{hint}</dd>
    </div>;
}

function OrdersByHour({hours}: {hours: {hour: number; count: number}[]}) {
    const t = useTranslations('analytics');
    const dark = useTheme().theme === 'dark';
    const ink = dark ? '#a9ada2' : '#5f635a';
    const total = hours.reduce((sum, {count}) => sum + count, 0);
    const peak = hours.reduce((best, hour) => hour.count > best.count ? hour : best, {hour: 0, count: 0});
    return <section className="card !p-4 sm:!p-5">
        <h2 className="text-base">{t('byHour')}</h2>
        <p className="mt-0.5 text-sm text-muted">{total ? t('busiest', {hour: hourLabel(peak.hour), count: peak.count}) : t('noOrders')}</p>
        {total > 0 && <>
            <div className="mt-4 h-60" aria-hidden>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hours} margin={{top: 4, right: 0, bottom: 0, left: -18}} barCategoryGap={3}>
                        <CartesianGrid vertical={false} stroke={dark ? 'rgba(255,255,255,.08)' : '#ebede6'}/>
                        <XAxis dataKey="hour" tickFormatter={hourLabel} tick={{fontSize: 12, fill: ink}} tickLine={false} axisLine={{stroke: dark ? 'rgba(255,255,255,.2)' : '#c9cdc0'}} minTickGap={16}/>
                        <YAxis allowDecimals={false} tick={{fontSize: 12, fill: ink}} tickLine={false} axisLine={false}/>
                        <Tooltip cursor={{fill: dark ? 'rgba(255,255,255,.06)' : 'rgba(25,27,25,.05)'}} content={({active, payload, label}) => active && payload?.length
                            ? <div className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm shadow-elevated dark:border-white/10 dark:bg-surface-dark-elevated"><span className="font-semibold text-ink dark:text-white">{t('orderCount', {count: Number(payload[0].value)})}</span><span className="block text-muted">{t('hourRange', {from: hourLabel(Number(label)), to: hourLabel((Number(label) + 1) % 24)})}</span></div> : null}/>
                        <Bar dataKey="count" fill={dark ? '#a9cf67' : '#657b3e'} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}/>
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <table className="sr-only"><caption>{t('byHour')}</caption><thead><tr><th scope="col">{t('hour')}</th><th scope="col">{t('orders')}</th></tr></thead><tbody>{hours.map(({hour, count}) => <tr key={hour}><th scope="row">{hourLabel(hour)}</th><td>{count}</td></tr>)}</tbody></table>
        </>}
    </section>;
}

function Ranking({title, rows}: {title: string; rows: {key: string; name: string; amount: number; text: string; detail?: string}[]}) {
    const t = useTranslations('analytics');
    const top = Math.max(1, ...rows.map(row => row.amount));
    return <section className="card !p-4 sm:!p-5">
        <h2 className="text-base">{title}</h2>
        {rows.length === 0 ? <p className="mt-2 text-sm text-muted">{t('noOrders')}</p> : <ol className="mt-3 space-y-3.5">
            {rows.map(row => <li key={row.key} className="text-sm">
                <div className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate font-medium text-ink dark:text-white">{row.name}</span>
                    <span className="tnum text-muted">{row.text}</span>
                    {row.detail && <span className="tnum min-w-[5.5rem] text-right font-medium text-ink dark:text-white">{row.detail}</span>}
                </div>
                <div className="mt-1.5 h-1.5 rounded-sm bg-surface-card dark:bg-white/[0.07]" aria-hidden><div className="h-full rounded-sm bg-primary dark:bg-[#a9cf67]" style={{width: `${Math.max(2, row.amount / top * 100)}%`}}/></div>
            </li>)}
        </ol>}
    </section>;
}

function ExportOrders({venueId}: {venueId: string}) {
    const t = useTranslations('analytics');
    const exportMutation = useExportOrdersCsv(venueId);
    const {data: venue} = useVenueSettings(venueId);
    const [since, setSince] = useState('');
    const [until, setUntil] = useState('');
    return <Popover>
        <PopoverTrigger className="btn-secondary"><Download className="h-4 w-4" aria-hidden/>{t('export')}</PopoverTrigger>
        <PopoverContent align="end" className="w-[min(calc(100vw-1.5rem),20rem)] space-y-4 p-4">
            <div><label htmlFor="export-from" className="field-label">{t('from')}</label><input id="export-from" type="date" value={since} max={until || undefined} onChange={(e) => setSince(e.target.value)} className="input"/></div>
            <div><label htmlFor="export-to" className="field-label">{t('to')}</label><input id="export-to" type="date" value={until} min={since || undefined} onChange={(e) => setUntil(e.target.value)} className="input"/><p className="field-hint">{t('exportHint', {days: venue?.analyticsHistoryDays ?? 30})}</p></div>
            <button onClick={() => exportMutation.mutate({since: since || undefined, until: until || undefined})} disabled={exportMutation.isPending} className="btn-primary w-full">{exportMutation.isPending ? t('exporting') : t('downloadCsv')}</button>
            {exportMutation.isError && <p role="alert" className="text-sm text-error dark:text-[#ffaba1]">{exportMutation.error instanceof ApiError ? exportMutation.error.message : t('exportFailed')}</p>}
        </PopoverContent>
    </Popover>;
}
