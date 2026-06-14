import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import type Stripe from "stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe subscription sync. Configure the endpoint in the Stripe dashboard:
 *   {APP_URL}/api/stripe/webhook
 * Events: checkout.session.completed, customer.subscription.created,
 *         customer.subscription.updated, customer.subscription.deleted,
 *         invoice.paid, invoice.payment_failed
 */
export async function POST(req: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: "Stripe webhook secret is not configured" }, { status: 500 });
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe secret key is not configured" }, { status: 500 });
  }

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid signature";
    return NextResponse.json({ error: `Webhook signature verification failed: ${message}` }, { status: 400 });
  }

  const db = supabaseAdmin();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "subscription") {
        await handleCompletedCheckout(db, session);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      await syncSubscription(db, event.data.object as Stripe.Subscription);
      break;
    }
    case "customer.subscription.deleted": {
      await syncSubscription(db, event.data.object as Stripe.Subscription);
      break;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      await syncSubscriptionFromInvoice(db, event.data.object as Stripe.Invoice);
      break;
    }
  }

  return NextResponse.json({ received: true });
}

function objectId(value: string | { id: string } | null | undefined) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function unixToIso(value: number | null | undefined) {
  return value ? new Date(value * 1000).toISOString() : null;
}

function firstPriceId(subscription: Stripe.Subscription) {
  return subscription.items.data[0]?.price?.id ?? null;
}

async function upsertBillingCustomer(
  db: any,
  customer: { user_id: string; stripe_customer_id: string; email?: string | null },
) {
  const payload = {
    user_id: customer.user_id,
    stripe_customer_id: customer.stripe_customer_id,
    email: customer.email ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data: existingByUser } = await db
    .from("billing_customers")
    .select("user_id")
    .eq("user_id", customer.user_id)
    .single();

  if (existingByUser) {
    await db.from("billing_customers").update(payload).eq("user_id", customer.user_id);
    return;
  }

  const { data: existingByCustomer } = await db
    .from("billing_customers")
    .select("user_id")
    .eq("stripe_customer_id", customer.stripe_customer_id)
    .single();

  if (existingByCustomer) {
    await db.from("billing_customers").update(payload).eq("stripe_customer_id", customer.stripe_customer_id);
    return;
  }

  await db.from("billing_customers").insert(payload);
}

async function resolveUserIdForCustomer(
  db: any,
  customerId: string,
  fallbackUserId?: string | null,
) {
  if (fallbackUserId) {
    await upsertBillingCustomer(db, {
      user_id: fallbackUserId,
      stripe_customer_id: customerId,
    });
    return fallbackUserId;
  }

  const { data: billingCustomer } = await db
    .from("billing_customers")
    .select("user_id")
    .eq("stripe_customer_id", customerId)
    .single();

  if (billingCustomer?.user_id) return billingCustomer.user_id as string;

  const customer = await stripe().customers.retrieve(customerId);
  if (customer.deleted) return null;

  const userId = customer.metadata?.app_user_id || customer.metadata?.supabase_user_id || null;
  if (!userId) return null;

  await upsertBillingCustomer(db, {
    user_id: userId,
    stripe_customer_id: customer.id,
    email: customer.email,
  });

  return userId;
}

async function handleCompletedCheckout(db: any, session: Stripe.Checkout.Session) {
  const customerId = objectId(session.customer);
  if (!customerId) return;

  const fallbackUserId = session.client_reference_id || session.metadata?.app_user_id || session.metadata?.supabase_user_id;
  const userId = await resolveUserIdForCustomer(db, customerId, fallbackUserId);
  if (!userId) return;

  await upsertBillingCustomer(db, {
    user_id: userId,
    stripe_customer_id: customerId,
    email: session.customer_details?.email ?? session.customer_email ?? null,
  });

  const subscriptionId = objectId(session.subscription);
  if (subscriptionId) {
    const subscription = await stripe().subscriptions.retrieve(subscriptionId);
    await syncSubscription(db, subscription, userId);
  }
}

async function syncSubscriptionFromInvoice(db: any, invoice: Stripe.Invoice) {
  const subscriptionId = objectId(invoice.subscription);
  if (!subscriptionId) return;

  const subscription = await stripe().subscriptions.retrieve(subscriptionId);
  await syncSubscription(db, subscription);
}

async function syncSubscription(db: any, subscription: Stripe.Subscription, knownUserId?: string) {
  const customerId = objectId(subscription.customer);
  if (!customerId) return;

  const userId = await resolveUserIdForCustomer(
    db,
    customerId,
    knownUserId || subscription.metadata?.app_user_id || subscription.metadata?.supabase_user_id,
  );

  if (!userId) return;

  const payload = {
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
    stripe_price_id: firstPriceId(subscription),
    status: subscription.status,
    cancel_at_period_end: subscription.cancel_at_period_end,
    current_period_start: unixToIso(subscription.current_period_start),
    current_period_end: unixToIso(subscription.current_period_end),
    canceled_at: unixToIso(subscription.canceled_at),
    ended_at: unixToIso(subscription.ended_at),
    latest_invoice_id: objectId(subscription.latest_invoice),
    metadata: subscription.metadata ?? {},
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await db
    .from("billing_subscriptions")
    .select("stripe_subscription_id")
    .eq("stripe_subscription_id", subscription.id)
    .single();

  if (existing) {
    await db
      .from("billing_subscriptions")
      .update(payload)
      .eq("stripe_subscription_id", subscription.id);
    return;
  }

  await db.from("billing_subscriptions").insert(payload);
}
