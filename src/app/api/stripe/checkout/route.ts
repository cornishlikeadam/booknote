import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { isMockMode } from "@/lib/supabase/mockDbServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BillingCustomer = {
  user_id: string;
  stripe_customer_id: string;
  email: string | null;
};

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

async function upsertBillingCustomer(db: any, customer: BillingCustomer) {
  const payload = { ...customer, updated_at: new Date().toISOString() };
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

async function getOrCreateBillingCustomer(db: any, user: { id: string; email?: string | null }) {
  const { data: existing } = await db
    .from("billing_customers")
    .select("stripe_customer_id, email")
    .eq("user_id", user.id)
    .single();

  if (existing?.stripe_customer_id) return existing.stripe_customer_id as string;

  const customer = await stripe().customers.create({
    email: user.email ?? undefined,
    metadata: {
      app_user_id: user.id,
      product: "booknote",
    },
  });

  await upsertBillingCustomer(db, {
    user_id: user.id,
    stripe_customer_id: customer.id,
    email: user.email ?? null,
  });

  return customer.id;
}

async function createMockCheckout(user: { id: string; email?: string | null }) {
  const db = supabaseAdmin();
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  await upsertBillingCustomer(db, {
    user_id: user.id,
    stripe_customer_id: `cus_mock_${user.id}`,
    email: user.email ?? null,
  });

  const existing = await db
    .from("billing_subscriptions")
    .select("stripe_subscription_id")
    .eq("stripe_subscription_id", `sub_mock_${user.id}`)
    .single();

  const payload = {
    user_id: user.id,
    stripe_customer_id: `cus_mock_${user.id}`,
    stripe_subscription_id: `sub_mock_${user.id}`,
    stripe_price_id: process.env.STRIPE_PRICE_PRO_MONTHLY || "price_mock_pro_monthly",
    status: "active",
    cancel_at_period_end: false,
    current_period_start: now.toISOString(),
    current_period_end: periodEnd.toISOString(),
    canceled_at: null,
    ended_at: null,
    latest_invoice_id: "in_mock_pro",
    metadata: { source: "mock_checkout" },
    updated_at: now.toISOString(),
  };

  if (existing.data) {
    await db
      .from("billing_subscriptions")
      .update(payload)
      .eq("stripe_subscription_id", payload.stripe_subscription_id);
  } else {
    await db.from("billing_subscriptions").insert(payload);
  }

  return NextResponse.json({ url: `${appUrl()}/billing?status=success&mock=true` });
}

/** POST { product?: "pro" } -> { url } Stripe Checkout session for the Pro monthly subscription. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  if (body.product && body.product !== "pro") {
    return NextResponse.json({ error: "Unsupported billing product" }, { status: 400 });
  }

  if (isMockMode()) {
    return createMockCheckout(user);
  }

  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_PRICE_PRO_MONTHLY) {
    return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
  }

  const db = supabaseAdmin();
  const customerId = await getOrCreateBillingCustomer(db, user);

  const session = await stripe().checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [{
      price: process.env.STRIPE_PRICE_PRO_MONTHLY,
      quantity: 1,
    }],
    client_reference_id: user.id,
    metadata: {
      app_user_id: user.id,
      product: "pro_subscription",
    },
    subscription_data: {
      metadata: {
        app_user_id: user.id,
        product: "pro_subscription",
      },
    },
    success_url: `${appUrl()}/billing?status=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/billing?status=cancelled`,
    allow_promotion_codes: true,
  });

  if (!session.url) {
    return NextResponse.json({ error: "Stripe did not return a Checkout URL" }, { status: 502 });
  }

  return NextResponse.json({ url: session.url });
}
