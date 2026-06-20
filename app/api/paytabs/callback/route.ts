import { NextResponse } from "next/server";

import { getPayTabsConfig, queryTransaction } from "@/lib/paytabs";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Server-to-server payment callback from PayTabs (IPN / recurring renewal).
 * We re-verify the transaction with PayTabs (never trust the body), then:
 *   - Authorised  → upgrade the org to Pro.
 *   - Failed      → downgrade the org to Free (covers failed renewals too).
 * Every processed transaction is recorded in billing_events keyed by tran_ref;
 * its UNIQUE constraint makes the whole handler idempotent (PayTabs retries
 * notifications, so the same tran_ref must never be applied twice).
 */
export async function POST(request: Request) {
  const cfg = getPayTabsConfig();
  if (!cfg) {
    return NextResponse.json({ error: "Billing not configured." }, { status: 503 });
  }

  try {
    // PayTabs may post JSON or form-encoded — handle both.
    const raw = await request.text();
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
    } catch {
      body = Object.fromEntries(new URLSearchParams(raw));
    }

    // PayTabs uses snake_case (IPN) or camelCase (return) field names — accept both.
    const tranRef =
      (body["tran_ref"] as string | undefined) ??
      (body["tranRef"] as string | undefined);
    if (!tranRef) {
      return NextResponse.json({ error: "Missing tran_ref." }, { status: 400 });
    }

    // Recover the org id from the data we set on the cart. The query response
    // doesn't always echo user_defined, so fall back to cart_id ("<orgId>:<ts>").
    const userDefined = body["user_defined"] as { udf1?: string } | undefined;
    const cartId = (body["cart_id"] ?? body["cartId"]) as string | undefined;
    const orgIdFromBody =
      userDefined?.udf1 ?? (cartId ? cartId.split(":")[0] : undefined);

    // Verify the payment authoritatively with PayTabs before trusting it.
    const result = await queryTransaction(cfg, tranRef);
    const orgId = result.orgId ?? orgIdFromBody ?? null;

    // Decide the resulting plan only for terminal outcomes. Non-terminal
    // statuses (e.g. pending) are acknowledged without changing anything.
    const nextPlan = result.paymentSucceeded
      ? "pro"
      : result.paymentFailed
        ? "free"
        : null;

    console.log("[paytabs] callback", {
      tranRef,
      orgId,
      rawStatus: result.rawStatus,
      nextPlan,
    });

    if (!orgId || nextPlan === null) {
      return NextResponse.json({ received: true, status: result.rawStatus });
    }

    const admin = createAdminClient();

    // Idempotency gate: record the transaction first. A duplicate tran_ref hits
    // the UNIQUE constraint (23505) — that means we've already applied it, so we
    // acknowledge and skip without touching the plan again.
    const { error: eventError } = await admin.from("billing_events").insert({
      organization_id: orgId,
      tran_ref: tranRef,
      status: result.paymentSucceeded ? "paid" : "failed",
      raw_status: result.rawStatus,
    });
    if (eventError) {
      if (eventError.code === "23505") {
        console.log("[paytabs] duplicate tran_ref, already processed:", tranRef);
        return NextResponse.json({ received: true, duplicate: true });
      }
      throw eventError;
    }

    // First time we've seen this transaction → apply the plan change.
    const { error: planError } = await admin
      .from("organizations")
      .update({ plan: nextPlan })
      .eq("id", orgId);
    if (planError) throw planError;

    return NextResponse.json({ received: true, plan: nextPlan });
  } catch (error) {
    console.error("[paytabs] Callback failed:", error);
    return NextResponse.json({ error: "Callback error." }, { status: 500 });
  }
}
