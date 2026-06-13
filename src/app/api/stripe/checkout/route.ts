import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { isMockMode } from "@/lib/supabase/mockDbServer";


/** POST { product: "pro" | "creator_pack" } → { url } Stripe Checkout session. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { product = "pro" } = await req.json();
  const db = supabaseAdmin();

  if (isMockMode()) {
    await db.from("profiles").update({ plan: "pro" }).eq("id", user.id);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    return NextResponse.json({ url: `${appUrl}/billing?status=success` });
  }

  const s = stripe();


  // reuse or create the Stripe customer
  const { data: profile } = await db
    .from("profiles").select("stripe_customer_id, email").eq("id", user.id).single();

  let customerId = profile?.stripe_customer_id;
  if (!customerId) {
    const customer = await s.customers.create({
      email: profile?.email ?? user.email ?? undefined,
      metadata: { supabase_user_id: user.id },
    });
    customerId = customer.id;
    await db.from("profiles").update({ stripe_customer_id: customerId }).eq("id", user.id);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const isSubscription = product === "pro";

  const session = await s.checkout.sessions.create({
    customer: customerId,
    mode: isSubscription ? "subscription" : "payment",
    line_items: [{
      price: isSubscription
        ? process.env.STRIPE_PRICE_PRO_MONTHLY!
        : process.env.STRIPE_PRICE_CREATOR_PACK!,
      quantity: 1,
    }],
    success_url: `${appUrl}/billing?status=success`,
    cancel_url: `${appUrl}/billing?status=cancelled`,
    metadata: { supabase_user_id: user.id, product },
  });

  return NextResponse.json({ url: session.url });
}
