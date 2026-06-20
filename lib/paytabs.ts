/**
 * Minimal PayTabs hosted-payment-page integration for the Pro upgrade.
 * We never trust the browser or the raw callback for the payment result —
 * `queryTransaction` re-checks the status with PayTabs server-to-server.
 */

export type PayTabsConfig = {
  profileId: string;
  serverKey: string;
  endpoint: string;
};

/** Reads PayTabs config from env, or null when billing isn't configured. */
export function getPayTabsConfig(): PayTabsConfig | null {
  const profileId = process.env.PAYTABS_PROFILE_ID;
  const serverKey = process.env.PAYTABS_SERVER_KEY;
  if (!profileId || !serverKey) return null;
  return {
    profileId,
    serverKey,
    // KSA: https://secure.paytabs.sa — UAE/Global: https://secure.paytabs.com
    endpoint: process.env.PAYTABS_ENDPOINT || "https://secure.paytabs.sa",
  };
}

export type CreatePaymentPageInput = {
  cartId: string;
  amount: number;
  currency: string;
  description: string;
  callbackUrl: string;
  returnUrl: string;
  orgId: string;
  customer: { name: string; email: string };
};

export type PayTabsPaymentPage = { tranRef: string; redirectUrl: string };

/** Creates a hosted payment page and returns the URL to redirect the buyer to. */
export async function createHostedPaymentPage(
  cfg: PayTabsConfig,
  input: CreatePaymentPageInput,
): Promise<PayTabsPaymentPage> {
  const res = await fetch(`${cfg.endpoint}/payment/request`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: cfg.serverKey },
    body: JSON.stringify({
      profile_id: Number(cfg.profileId),
      tran_type: "sale",
      tran_class: "ecom",
      cart_id: input.cartId,
      cart_currency: input.currency,
      cart_amount: input.amount,
      cart_description: input.description,
      paypage_lang: "en",
      customer_details: { name: input.customer.name, email: input.customer.email },
      callback: input.callbackUrl,
      return: input.returnUrl,
      // Carry the org id so the callback knows which tenant to upgrade.
      user_defined: { udf1: input.orgId },
    }),
  });

  const data = (await res.json()) as {
    tran_ref?: string;
    redirect_url?: string;
    message?: string;
  };
  if (!res.ok || !data.redirect_url || !data.tran_ref) {
    throw new Error(data.message || "PayTabs payment request failed.");
  }
  return { tranRef: data.tran_ref, redirectUrl: data.redirect_url };
}

export type PayTabsQueryResult = {
  /** Authorised — the org should be on Pro. */
  paymentSucceeded: boolean;
  /** Terminal failure (declined/error/cancelled/expired/voided) — downgrade. */
  paymentFailed: boolean;
  /** Raw PayTabs response_status (A, D, E, C, X, V, …). */
  rawStatus: string | null;
  orgId: string | null;
};

// Terminal failure statuses: Declined, Error, Cancelled, eXpired, Voided.
const FAILED_STATUSES = new Set(["D", "E", "C", "X", "V"]);

/** Authoritatively verifies a transaction by querying PayTabs directly. */
export async function queryTransaction(
  cfg: PayTabsConfig,
  tranRef: string,
): Promise<PayTabsQueryResult> {
  const res = await fetch(`${cfg.endpoint}/payment/query`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: cfg.serverKey },
    body: JSON.stringify({ profile_id: Number(cfg.profileId), tran_ref: tranRef }),
  });
  const data = (await res.json()) as {
    cart_id?: string;
    payment_result?: { response_status?: string };
    user_defined?: { udf1?: string };
  };
  // The query response carries cart_id ("<orgId>:<ts>") even when user_defined
  // isn't echoed, so it's the most reliable source of the org id.
  const orgId =
    data.user_defined?.udf1 ??
    (data.cart_id ? data.cart_id.split(":")[0] : null);
  const rawStatus = data.payment_result?.response_status ?? null;
  return {
    // PayTabs response_status "A" = Authorised/Approved.
    paymentSucceeded: rawStatus === "A",
    paymentFailed: rawStatus !== null && FAILED_STATUSES.has(rawStatus),
    rawStatus,
    orgId,
  };
}
