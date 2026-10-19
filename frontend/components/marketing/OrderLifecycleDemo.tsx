'use client';

import {useState} from 'react';
import {ArrowLeft, ArrowRight, Check, RotateCcw} from 'lucide-react';

const orders = [
    {table: 'Table 04', number: '#032', items: 'Margherita, iced latte', total: '13.50'},
    {table: 'Table 08', number: '#033', items: 'Mushroom toast, flat white', total: '16.00'},
    {table: 'Table 11', number: '#034', items: 'Caesar salad, lemonade', total: '18.50'},
];
const states = ['Received', 'Viewed', 'Preparing', 'Ready', 'Served'];

export function OrderLifecycleDemo() {
    const [selected, setSelected] = useState(0);
    const [status, setStatus] = useState(0);
    const order = orders[selected];

    function chooseOrder(index: number) {
        setSelected(index);
        setStatus(0);
    }

    return <section aria-labelledby="demo-title" className="rounded-2xl border border-[#373a34] bg-[#191b19] p-4 text-white shadow-[0_24px_70px_-40px_rgba(0,0,0,.65)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
            <div><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c5ef7c]">Interactive preview · sample data</p><h3 id="demo-title" className="mt-1.5 text-lg font-semibold tracking-tight text-white">Order lifecycle</h3></div>
            <button type="button" onClick={() => setStatus(0)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-gray-300 transition hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5ef7c]"><RotateCcw className="h-3.5 w-3.5"/>Reset demo</button>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-[180px_1fr]">
            <div className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible">
                {orders.map((item, index) => <button key={item.number} type="button" onClick={() => chooseOrder(index)} aria-pressed={selected === index} className={`min-w-[138px] rounded-xl border p-3 text-left transition md:min-w-0 ${selected === index ? 'border-[#c5ef7c]/60 bg-[#c5ef7c]/10' : 'border-white/10 bg-white/[0.025] hover:bg-white/[0.06]'}`}><span className="flex items-center justify-between text-xs font-semibold"><span>{item.table}</span><span className="font-mono text-[10px] text-gray-400">{item.number}</span></span><span className="mt-1 block truncate text-[10px] text-gray-400">{item.items}</span></button>)}
            </div>
            <div className="min-w-0 rounded-xl border border-white/10 bg-[#111310] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-[10px] uppercase tracking-wider text-gray-500">{order.number} · {order.table}</p><p className="mt-1.5 text-sm font-semibold">{order.items}</p></div><span className="rounded-md bg-white/[0.06] px-2.5 py-1.5 font-mono text-xs text-gray-200">€{order.total}</span></div>
                <ol aria-label={`Order status: ${states[status]}`} className="mt-6 grid grid-cols-5 gap-1.5">
                    {states.map((state, index) => <li key={state} className="min-w-0"><div className={`mb-2 h-1 rounded-full transition-colors duration-300 motion-reduce:transition-none ${index <= status ? 'bg-[#c5ef7c]' : 'bg-white/10'}`}/><span className={`block truncate text-[9px] sm:text-[10px] ${index === status ? 'font-semibold text-[#d7f4a5]' : index < status ? 'text-gray-300' : 'text-gray-600'}`}>{state}</span></li>)}
                </ol>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4"><p className="inline-flex items-center gap-2 text-xs text-gray-400"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#c5ef7c]/10 text-[#c5ef7c]"><Check className="h-3.5 w-3.5"/></span>Current stage: <span className="font-semibold text-white">{states[status]}</span></p><div className="flex gap-2"><button type="button" onClick={() => setStatus((current) => Math.max(0, current - 1))} disabled={status === 0} aria-label="Move order to previous stage" className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-gray-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-35"><ArrowLeft className="h-4 w-4"/></button><button type="button" onClick={() => setStatus((current) => Math.min(states.length - 1, current + 1))} disabled={status === states.length - 1} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#c5ef7c] px-3.5 text-xs font-bold text-[#191b19] transition hover:bg-[#d4f69a] disabled:cursor-not-allowed disabled:opacity-45">Advance stage <ArrowRight className="h-3.5 w-3.5"/></button></div></div>
            </div>
        </div>
        <p className="mt-3 text-[10px] leading-5 text-gray-500">This is a local product demo. It doesn’t create a real order or connect to a venue.</p>
    </section>;
}
