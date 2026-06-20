import { cookies } from "next/headers";

import { createClient } from "@/lib/supabase/server";
import type { PlanTier } from "@/lib/plans";

export const ACTIVE_ORG_COOKIE = "active_org";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  plan: PlanTier;
};

/**
 * Organizations the signed-in user belongs to. RLS (`is_org_member`) guarantees
 * this only ever returns the caller's own orgs — never another tenant's.
 */
export async function getUserOrganizations(): Promise<Organization[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("id, name, slug, plan")
    .order("name", { ascending: true });

  if (error) {
    console.error("[org] Failed to load organizations:", error);
    return [];
  }
  return data ?? [];
}

/**
 * Resolves the active organization from the cookie, validating it against the
 * user's real memberships. An unknown/foreign id falls back to the first org,
 * so a tampered cookie can never select an org the user isn't part of.
 */
export async function resolveActiveOrg(
  orgs: Organization[],
): Promise<Organization | null> {
  if (orgs.length === 0) return null;
  const cookieStore = await cookies();
  const activeId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  return orgs.find((org) => org.id === activeId) ?? orgs[0];
}
