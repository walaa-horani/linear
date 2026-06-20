import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getUserOrganizations, resolveActiveOrg } from "@/lib/active-org";
import { Onboarding } from "@/components/kanban/onboarding";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const orgs = await getUserOrganizations();
  const activeOrg = await resolveActiveOrg(orgs);
  if (activeOrg) redirect(`/organization/${activeOrg.id}`);

  return <Onboarding />;
}
