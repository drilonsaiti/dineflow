import {BadRequestException, Injectable, RawBodyRequest} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {Request} from 'express';
import Stripe from 'stripe';
import {requiredAppUrl} from '../common/app-urls';
import {PrismaService} from '../prisma/prisma.service';

const PLAN_LIMITS = {
    FREE: {maxTables: 10, analyticsHistoryDays: 30},
    PRO: {maxTables: 30, analyticsHistoryDays: 90},
    BUSINESS: {maxTables: 100, analyticsHistoryDays: 365},
} as const;

@Injectable()
export class BillingService {
    private readonly stripe: Stripe;

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {
        this.stripe = new Stripe(config.getOrThrow('STRIPE_SECRET_KEY'));
    }

    private priceIdFor(plan: 'PRO' | 'BUSINESS'): string {
        const key = plan === 'PRO' ? 'STRIPE_PRICE_PRO' : 'STRIPE_PRICE_BUSINESS';
        return this.config.getOrThrow(key);
    }

    async createCheckoutSession(venueId: string, plan: 'PRO' | 'BUSINESS', userEmail: string, operation: string) {
        const venue = await this.prisma.venue.findUniqueOrThrow({where: {id: venueId}});
        const frontendUrl = requiredAppUrl('PUBLIC_APP_URL', key => this.config.get<string>(key));

        const session = await this.stripe.checkout.sessions.create({
            mode: 'subscription',
            customer: venue.stripeCustomerId ?? undefined,
            customer_email: venue.stripeCustomerId ? undefined : userEmail,
            line_items: [{price: this.priceIdFor(plan), quantity: 1}],
            // metadata lands on the session AND (via subscription_data) on the
            // subscription itself, so the webhook can resolve venueId either way.
            metadata: {venueId},
            subscription_data: {metadata: {venueId}},
            success_url: `${frontendUrl}/admin/${venueId}/settings?billing=success`,
            cancel_url: `${frontendUrl}/admin/${venueId}/settings?billing=cancelled`,
        }, {idempotencyKey: `checkout:${venueId}:${plan}:${operation}`});

        return {url: session.url};
    }

    async createPortalSession(venueId: string) {
        const venue = await this.prisma.venue.findUniqueOrThrow({where: {id: venueId}});
        if (!venue.stripeCustomerId) {
            throw new BadRequestException('No billing account yet — upgrade first.');
        }
        const frontendUrl = requiredAppUrl('PUBLIC_APP_URL', key => this.config.get<string>(key));
        const session = await this.stripe.billingPortal.sessions.create({
            customer: venue.stripeCustomerId,
            return_url: `${frontendUrl}/admin/${venueId}/settings`,
        });
        return {url: session.url};
    }

    async handleWebhook(req: RawBodyRequest<Request>, signature: string) {
        if (!req.rawBody) throw new BadRequestException('Missing raw body');

        let event: Stripe.Event;
        try {
            event = this.stripe.webhooks.constructEvent(
                req.rawBody,
                signature,
                this.config.getOrThrow('STRIPE_WEBHOOK_SECRET'),
            );
        } catch (err) {
            throw new BadRequestException(`Webhook signature verification failed: ${(err as Error).message}`);
        }

        const checkout = event.type === 'checkout.session.completed' ? event.data.object : null;
        const incoming = event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated' ||
            event.type === 'customer.subscription.deleted' ? event.data.object : null;
        const subscriptionId = incoming?.id ?? checkout?.subscription;
        const venueId = (incoming ?? checkout)?.metadata?.venueId;
        if (!venueId || typeof subscriptionId !== 'string') return {received: true};
        await this.prisma.withVenueScope(venueId, async tx => {
            await tx.$queryRaw`SELECT id FROM "Venue" WHERE id = ${venueId}::uuid FOR UPDATE`;
            if (await tx.billingEvent.findUnique({where: {id: event.id}})) return;
            const venue = await tx.venue.findUniqueOrThrow({where: {id: venueId}});
            const sub = await this.stripe.subscriptions.retrieve(subscriptionId);
            if (sub.metadata.venueId !== venueId || typeof sub.customer !== 'string' ||
                (checkout && checkout.customer !== sub.customer) || (venue.stripeCustomerId && venue.stripeCustomerId !== sub.customer)) {
                throw new BadRequestException('Subscription binding does not match the venue.');
            }
            if (venue.stripeSubscriptionId && venue.stripeSubscriptionId !== sub.id) {
                const previous = await this.stripe.subscriptions.retrieve(venue.stripeSubscriptionId);
                if (previous.created >= sub.created || !['canceled', 'incomplete_expired', 'unpaid'].includes(previous.status)) return;
            }
            const price = sub.items.data[0]?.price.id;
            const eligible = ['active','trialing','past_due'].includes(sub.status);
            const plan = eligible && price === this.config.get('STRIPE_PRICE_BUSINESS') ? 'BUSINESS'
                : eligible && price === this.config.get('STRIPE_PRICE_PRO') ? 'PRO' : 'FREE';
            const subscriptionStatus = sub.status === 'past_due' ? 'PAST_DUE' : sub.status === 'trialing' ? 'TRIALING'
                : sub.status === 'active' ? 'ACTIVE' : 'CANCELLED';
            await tx.venue.update({where: {id: venueId}, data: {stripeSubscriptionId: sub.id, stripeCustomerId: sub.customer,
                plan, subscriptionStatus, ...PLAN_LIMITS[plan]}});
            await tx.billingEvent.create({data: {id: event.id}});
        });
        return {received: true};
    }
}
