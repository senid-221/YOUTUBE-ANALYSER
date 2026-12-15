import Stripe from 'stripe';

export type PaidPlanId = 'pro' | 'studio';
export type PlanId = 'free' | PaidPlanId;

export interface BillingSubscriptionStatus {
  configured: boolean;
  plan: PlanId;
  status: string;
  customerId: string | null;
  subscriptionId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

const PLAN_PRICES_CENTS: Record<PaidPlanId, { amount: number; name: string }> = {
  pro: { amount: 2900, name: 'CreatorPilot AI — Creator Pro' },
  studio: { amount: 7900, name: 'CreatorPilot AI — Media Studio' },
};

function getStripeClient(): Stripe | null {
  const key = process.env['STRIPE_SECRET_KEY']?.trim();
  if (!key) return null;
  return new Stripe(key);
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env['STRIPE_SECRET_KEY']?.trim());
}

function resolvePlanFromSubscription(sub: Stripe.Subscription): PlanId {
  const metaPlan = sub.metadata?.['plan'];
  if (metaPlan === 'pro' || metaPlan === 'studio') return metaPlan;

  const pricePro = process.env['STRIPE_PRICE_PRO']?.trim();
  const priceStudio = process.env['STRIPE_PRICE_STUDIO']?.trim();
  const itemPrice = sub.items?.data?.[0]?.price;
  if (itemPrice) {
    if (priceStudio && itemPrice.id === priceStudio) return 'studio';
    if (pricePro && itemPrice.id === pricePro) return 'pro';
    if (itemPrice.unit_amount === 7900) return 'studio';
    if (itemPrice.unit_amount === 2900) return 'pro';
  }
  return 'pro';
}

async function findCustomerForUser(
  stripe: Stripe,
  uid: string,
): Promise<Stripe.Customer | null> {
  const found = await stripe.customers.search({
    query: `metadata['firebaseUid']:'${uid.replace(/'/g, '')}'`,
    limit: 1,
  });
  return found.data[0] ?? null;
}

export async function getUserSubscriptionStatus(
  uid: string,
): Promise<BillingSubscriptionStatus> {
  const stripe = getStripeClient();
  if (!stripe) {
    return {
      configured: false,
      plan: 'free',
      status: 'unconfigured',
      customerId: null,
      subscriptionId: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    };
  }

  const customer = await findCustomerForUser(stripe, uid);
  if (!customer) {
    return {
      configured: true,
      plan: 'free',
      status: 'none',
      customerId: null,
      subscriptionId: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    };
  }

  const subs = await stripe.subscriptions.list({
    customer: customer.id,
    status: 'all',
    limit: 10,
  });

  const activeSub =
    subs.data.find((s) => s.status === 'active' || s.status === 'trialing') ??
    subs.data[0] ??
    null;

  if (!activeSub || (activeSub.status !== 'active' && activeSub.status !== 'trialing')) {
    return {
      configured: true,
      plan: 'free',
      status: activeSub?.status ?? 'none',
      customerId: customer.id,
      subscriptionId: activeSub?.id ?? null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    };
  }

  const periodEnd = activeSub.items?.data?.[0]?.current_period_end ?? null;
  return {
    configured: true,
    plan: resolvePlanFromSubscription(activeSub),
    status: activeSub.status,
    customerId: customer.id,
    subscriptionId: activeSub.id,
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: Boolean(activeSub.cancel_at_period_end),
  };
}

export async function createCheckoutSession(params: {
  uid: string;
  email: string;
  plan: PaidPlanId;
  appUrl: string;
}): Promise<{ url: string; sessionId: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error(
      'Stripe billing is not configured. Set STRIPE_SECRET_KEY in Settings > Secrets to enable live subscription checkout.',
    );
  }

  let customer = await findCustomerForUser(stripe, params.uid);
  if (!customer) {
    customer = await stripe.customers.create({
      email: params.email,
      metadata: { firebaseUid: params.uid },
    });
  }

  const configuredPriceId =
    params.plan === 'studio'
      ? process.env['STRIPE_PRICE_STUDIO']?.trim()
      : process.env['STRIPE_PRICE_PRO']?.trim();

  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
    ? { price: configuredPriceId, quantity: 1 }
    : {
        price_data: {
          currency: 'usd',
          unit_amount: PLAN_PRICES_CENTS[params.plan].amount,
          recurring: { interval: 'month' },
          product_data: {
            name: PLAN_PRICES_CENTS[params.plan].name,
          },
        },
        quantity: 1,
      };

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customer.id,
    client_reference_id: params.uid,
    line_items: [lineItem],
    allow_promotion_codes: true,
    subscription_data: {
      metadata: {
        firebaseUid: params.uid,
        plan: params.plan,
      },
    },
    metadata: {
      firebaseUid: params.uid,
      plan: params.plan,
    },
    success_url: `${params.appUrl}/billing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.appUrl}/billing?canceled=1`,
  });

  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }

  return { url: session.url, sessionId: session.id };
}

export async function verifyCheckoutSessionForUser(
  sessionId: string,
  uid: string,
): Promise<BillingSubscriptionStatus> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe billing is not configured.');
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const ownerUid = session.client_reference_id || session.metadata?.['firebaseUid'];
  if (ownerUid !== uid) {
    throw new Error('Checkout session does not belong to the signed-in account.');
  }

  return getUserSubscriptionStatus(uid);
}

export async function createBillingPortalSession(params: {
  uid: string;
  appUrl: string;
}): Promise<{ url: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe billing is not configured.');
  }

  const customer = await findCustomerForUser(stripe, params.uid);
  if (!customer) {
    throw new Error('No active Stripe customer record found for this account yet.');
  }

  const portal = await stripe.billingPortal.sessions.create({
    customer: customer.id,
    return_url: `${params.appUrl}/billing`,
  });

  return { url: portal.url };
}

export function constructStripeWebhookEvent(
  rawBody: Buffer,
  signatureHeader: string | undefined,
): Stripe.Event {
  const stripe = getStripeClient();
  const webhookSecret = process.env['STRIPE_WEBHOOK_SECRET']?.trim();
  if (!stripe || !webhookSecret || !signatureHeader) {
    throw new Error('Stripe webhook verification is not configured.');
  }
  return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
}
