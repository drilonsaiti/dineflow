'use client';

import {useState} from 'react';
import {CheckCircle2, ExternalLink, Star} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useSubmitFeedback} from '@/hooks/usePublicOrders';

/** One to five stars and a comment. Everyone who rated is offered the public
 * review page, whatever they gave: asking only happy guests breaks Google's
 * rules and would mislead other guests. */
export function RateMeal({token, orderId, reviewUrl}: {token: string; orderId: string; reviewUrl?: string | null}) {
    const t = useTranslations('tracking');
    const tCommon = useTranslations('common');
    const feedback = useSubmitFeedback(orderId);
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');

    if (feedback.isSuccess) return <div className="space-y-3">
        <p role="status" className="flex items-center gap-2 text-ink dark:text-white"><CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden/>{t('thanksForFeedback')}</p>
        <ReviewLink url={reviewUrl}/>
    </div>;

    return <section className="rounded-2xl p-5 text-center" style={{backgroundColor: 'color-mix(in srgb, var(--brand-color) 10%, transparent)'}}>
        <h2 className="text-lg">{t('howWasEverything')}</h2>
        <div className="mt-2 flex justify-center">
            {[1, 2, 3, 4, 5].map(n => <button key={n} onClick={() => setRating(n)} aria-label={t('starLabel', {n})} aria-pressed={n === rating} className="flex h-12 w-12 items-center justify-center">
                <Star className={`h-8 w-8 ${n <= rating ? 'fill-current text-warning' : 'text-muted-soft'}`} aria-hidden/>
            </button>)}
        </div>
        {rating > 0 && <div className="mt-3 space-y-3">
            <textarea className="input" rows={2} maxLength={500} aria-label={t('feedbackPlaceholder')} placeholder={t('feedbackPlaceholder')} value={comment} onChange={event => setComment(event.target.value)}/>
            {feedback.isError && <p role="alert" className="text-sm text-error dark:text-[#ffaba1]">{tCommon('loadFailed')}</p>}
            <button onClick={() => feedback.mutate({tableToken: token, rating, comment: comment.trim() || undefined})} disabled={feedback.isPending} className="btn-brand w-full">{feedback.isPending ? t('submitting') : t('submit')}</button>
        </div>}
    </section>;
}

export function ReviewLink({url}: {url?: string | null}) {
    const t = useTranslations('tracking');
    if (!url) return null;
    return <a href={url} target="_blank" rel="noreferrer" className="btn-secondary w-full !rounded-xl"><ExternalLink className="h-4 w-4" aria-hidden/>{t('leaveReview')}</a>;
}
