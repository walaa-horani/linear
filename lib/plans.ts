import type { Database } from "@/lib/types/database.types";

export type PlanTier = Database["public"]["Enums"]["plan_tier"];

export type PlanLimits = {
  /** Max members (seats) allowed in the org. */
  seats: number;
  /** Max projects allowed in the org. */
  projects: number;
  /** Max issues allowed across the whole org. */
  issues: number;
  /** Whether the AI Agent features are available. */
  ai: boolean;
};

export type PlanConfig = {
  slug: PlanTier;
  name: string;
  /** Flat monthly price in USD. */
  basePrice: number;
  /** Additional monthly price per seat in USD. */
  perSeatPrice: number;
  limits: PlanLimits;
};

/** Sentinel for "no cap". `Number.isFinite` is false for this. */
export const UNLIMITED = Number.POSITIVE_INFINITY;

/**
 * Single source of truth for the SaaS tiers. Limits are enforced server-side
 * (see app/actions.ts); pricing is surfaced on the billing page and used by
 * the PayTabs checkout.
 */
export const PLANS: Record<PlanTier, PlanConfig> = {
  free: {
    slug: "free",
    name: "Free",
    basePrice: 0,
    perSeatPrice: 0,
    limits: { seats: 3, projects: 2, issues: 100, ai: false },
  },
  pro: {
    slug: "pro",
    name: "Pro",
    basePrice: 20,
    perSeatPrice: 10,
    limits: {
      seats: UNLIMITED,
      projects: UNLIMITED,
      issues: UNLIMITED,
      ai: true,
    },
  },
};

/** Resolves a plan config, defaulting unknown/missing plans to Free. */
export function planConfig(plan: PlanTier | null | undefined): PlanConfig {
  return PLANS[plan ?? "free"] ?? PLANS.free;
}

export function isUnlimited(value: number): boolean {
  return !Number.isFinite(value);
}

/** True when adding one more item to `used` stays within `limit`. */
export function withinLimit(used: number, limit: number): boolean {
  return isUnlimited(limit) || used < limit;
}

export function isPro(plan: PlanTier | null | undefined): boolean {
  return (plan ?? "free") === "pro";
}

export function aiEnabled(plan: PlanTier | null | undefined): boolean {
  return planConfig(plan).limits.ai;
}

/** Monthly total for a plan at a given seat count: base + perSeat × seats. */
export function monthlyTotal(plan: PlanTier, seats: number): number {
  const cfg = planConfig(plan);
  return cfg.basePrice + cfg.perSeatPrice * Math.max(seats, 0);
}

/** Human-readable limit, rendering the unlimited sentinel as "Unlimited". */
export function formatLimit(value: number): string {
  return isUnlimited(value) ? "Unlimited" : String(value);
}
