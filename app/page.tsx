import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { KanbanBoard } from "@/components/kanban/kanban-board";
import { Onboarding } from "@/components/kanban/onboarding";
import type { Issue } from "@/lib/kanban";

// Reads per-request auth from cookies, so it must render dynamically.
export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Unauthenticated users are redirected by middleware too; this is a safety net.
  if (!user) redirect("/login");

  // Rule 1 & 2: all data access on the server, wrapped in try/catch, logging
  // the raw error and handing the UI only safe values.
  let initialIssues: Issue[] = [];
  let members: { id: string; full_name: string | null; email: string }[] = [];
  let teamId: string | null = null;
  let loadError = false;

  try {
    // The user's first team doubles as the "has a workspace?" signal and the
    // target team for new issues.
    const { data: team, error: teamError } = await supabase
      .from("teams")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (teamError) throw teamError;

    teamId = team?.id ?? null;

    if (teamId) {
      const [issuesResult, membersResult] = await Promise.all([
        supabase
          .from("issues")
          .select("*")
          .order("position", { ascending: true }),
        supabase.from("profiles").select("id, full_name, email").order("email"),
      ]);
      if (issuesResult.error) throw issuesResult.error;
      if (membersResult.error) throw membersResult.error;
      initialIssues = issuesResult.data ?? [];
      members = membersResult.data ?? [];
    }
  } catch (error) {
    console.error("[board] Failed to load board:", error);
    loadError = true;
  }

  // No workspace yet → show the onboarding/seed prompt.
  if (!teamId && !loadError) {
    return <Onboarding />;
  }

  return (
    <KanbanBoard
      initialIssues={initialIssues}
      loadError={loadError}
      userEmail={user.email ?? ""}
      teamId={teamId}
      members={members}
      currentUserId={user.id}
    />
  );
}
