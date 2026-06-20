import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { KanbanBoard } from "@/components/kanban/kanban-board";
import { Onboarding } from "@/components/kanban/onboarding";
import { getUserOrganizations } from "@/lib/active-org";
import type { Issue, Project, Cycle } from "@/lib/kanban";

export const dynamic = "force-dynamic";

export default async function OrgBoardPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const orgs = await getUserOrganizations();
  const activeOrg = orgs.find((o) => o.id === orgId) ?? null;

  if (!activeOrg) {
    return <Onboarding />;
  }

  let initialIssues: Issue[] = [];
  let members: { id: string; full_name: string | null; email: string }[] = [];
  let teamIds: string[] = [];
  let projects: Project[] = [];
  let cycles: Cycle[] = [];
  let loadError = false;

  try {
    const [teamsResult, membersResult, projectsResult] = await Promise.all([
      supabase
        .from("teams")
        .select("id")
        .eq("organization_id", activeOrg.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("organization_members")
        .select("profiles(id, full_name, email)")
        .eq("organization_id", activeOrg.id),
      supabase
        .from("projects")
        .select("*")
        .eq("organization_id", activeOrg.id)
        .order("name"),
    ]);

    if (teamsResult.error) throw teamsResult.error;
    if (membersResult.error) throw membersResult.error;
    if (projectsResult.error) throw projectsResult.error;

    teamIds = teamsResult.data?.map((t) => t.id) ?? [];
    projects = projectsResult.data ?? [];

    members = (membersResult.data ?? [])
      .map(
        (m) =>
          m.profiles as { id: string; full_name: string | null; email: string },
      )
      .filter(Boolean);
    members.sort((a, b) => (a.email || "").localeCompare(b.email || ""));

    if (teamIds.length > 0) {
      const [issuesResult, cyclesResult] = await Promise.all([
        supabase
          .from("issues")
          .select("*")
          .in("team_id", teamIds)
          .order("position", { ascending: true }),
        supabase
          .from("cycles")
          .select("*")
          .in("team_id", teamIds)
          .order("starts_at", { ascending: false }),
      ]);
      if (issuesResult.error) throw issuesResult.error;
      if (cyclesResult.error) throw cyclesResult.error;
      initialIssues = issuesResult.data ?? [];
      cycles = cyclesResult.data ?? [];
    }
  } catch (error) {
    console.error("[board] Failed to load board:", error);
    loadError = true;
  }

  return (
    <KanbanBoard
      key={activeOrg.id}
      orgId={activeOrg.id}
      initialIssues={initialIssues}
      loadError={loadError}
      userEmail={user.email ?? ""}
      teamIds={teamIds}
      orgs={orgs}
      activeOrg={activeOrg}
      members={members}
      projects={projects}
      cycles={cycles}
      currentUserId={user.id}
    />
  );
}
