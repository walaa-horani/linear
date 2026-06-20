"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import {
  ACTIVE_ORG_COOKIE,
  getUserOrganizations,
  resolveActiveOrg,
} from "@/lib/active-org";
import {
  ALL_PRIORITIES,
  ALL_STATUSES,
  type Cycle,
  type Issue,
  type IssuePriority,
  type IssueStatus,
} from "@/lib/kanban";
import { aiEnabled, monthlyTotal, planConfig, withinLimit } from "@/lib/plans";
import { createHostedPaymentPage, getPayTabsConfig } from "@/lib/paytabs";
import { generateIssueDraftFromPrompt, type IssueDraft } from "@/lib/gemini";

const ORG_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

type ActionResult<T = undefined> =
  | { success: true; data?: T }
  | { error: string };

const SAMPLE_ISSUES: {
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
}[] = [
    { title: "Set up CI/CD pipeline", status: "backlog", priority: "medium" },
    { title: "Define design tokens", status: "backlog", priority: "low" },
    { title: "Implement auth flow", status: "todo", priority: "high" },
    { title: "Write end-to-end tests", status: "todo", priority: "medium" },
    { title: "Realtime board sync", status: "in_progress", priority: "urgent" },
    { title: "Fix subscription cleanup", status: "in_progress", priority: "high" },
    { title: "Polish onboarding empty states", status: "done", priority: "low" },
    { title: "Ship landing page", status: "done", priority: "no_priority" },
  ];

/**
 * Provisions a demo workspace for the signed-in user: an organization (which,
 * via trigger, enrolls them as owner), a team, and a set of sample issues.
 * All writes go through RLS as the current user.
 */
export async function seedDemoWorkspace(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const orgId = crypto.randomUUID();
  const teamId = crypto.randomUUID();

  try {
    const { error: orgError } = await supabase.from("organizations").insert({
      id: orgId,
      name: "Demo Workspace",
      slug: `demo-${crypto.randomUUID().slice(0, 8)}`,
      owner_id: user.id,
    });
    if (orgError) throw orgError;

    const { error: teamError } = await supabase.from("teams").insert({
      id: teamId,
      organization_id: orgId,
      name: "Engineering",
      key: "ENG",
    });
    if (teamError) throw teamError;

    const rows = SAMPLE_ISSUES.map((issue) => ({
      team_id: teamId,
      creator_id: user.id,
      assignee_id: user.id,
      title: issue.title,
      status: issue.status,
      priority: issue.priority,
    }));

    const { error: issuesError } = await supabase.from("issues").insert(rows);
    if (issuesError) throw issuesError;
  } catch (error) {
    console.error("[seed] Failed to create demo workspace:", error);
    return { error: "Could not create the demo workspace. Please try again." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_ORG_COOKIE, orgId, ORG_COOKIE_OPTIONS);
  redirect(`/organization/${orgId}`);
}

/** Moves an issue to a new status. Realtime then broadcasts the change. */
export async function updateIssueStatus(
  issueId: string,
  status: IssueStatus,
): Promise<ActionResult> {
  if (!issueId || !ALL_STATUSES.includes(status)) {
    return { error: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase
      .from("issues")
      .update({ status })
      .eq("id", issueId);
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to update status:", error);
    return { error: "Could not update the issue. Please try again." };
  }

  // No revalidatePath: the board updates optimistically and reconciles via
  // Realtime, so a route refresh would just add latency.
  return { success: true };
}

/**
 * Moves an issue to a status and a manual board position (drag and drop).
 * Realtime broadcasts the change to other tabs.
 */
export async function moveIssue(
  issueId: string,
  status: IssueStatus,
  position: number,
): Promise<ActionResult> {
  if (!issueId || !ALL_STATUSES.includes(status) || !Number.isFinite(position)) {
    return { error: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase
      .from("issues")
      .update({ status, position })
      .eq("id", issueId);
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to move issue:", error);
    return { error: "Could not move the issue. Please try again." };
  }

  return { success: true };
}

/**
 * Creates a new issue in the given team. Returns the created row so the board
 * can show it instantly; Realtime delivers it to other tabs (deduped by id).
 */
export async function createIssue(input: {
  teamId: string;
  projectId?: string | null;
  cycleId?: string | null;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
}): Promise<{ success: true; issue: Issue } | { error: string }> {
  const title = input.title?.trim();
  if (!input.teamId || !title) {
    return { error: "A title is required." };
  }
  if (!ALL_STATUSES.includes(input.status)) {
    return { error: "Invalid status." };
  }
  if (!ALL_PRIORITIES.includes(input.priority)) {
    return { error: "Invalid priority." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Plan gating: enforce the org-wide issue cap for the tier (Free = 100).
  try {
    const { data: team, error: teamError } = await supabase
      .from("teams")
      .select("organization_id")
      .eq("id", input.teamId)
      .maybeSingle();
    if (teamError) throw teamError;

    if (team?.organization_id) {
      const { data: org, error: orgError } = await supabase
        .from("organizations")
        .select("plan")
        .eq("id", team.organization_id)
        .maybeSingle();
      if (orgError) throw orgError;

      const limit = planConfig(org?.plan).limits.issues;
      // Only Free has a finite cap, so Pro skips the count entirely.
      if (Number.isFinite(limit)) {
        const { data: teamRows, error: teamsError } = await supabase
          .from("teams")
          .select("id")
          .eq("organization_id", team.organization_id);
        if (teamsError) throw teamsError;
        const teamIds = (teamRows ?? []).map((t) => t.id);

        const { count, error: countError } = await supabase
          .from("issues")
          .select("id", { count: "exact", head: true })
          .in("team_id", teamIds);
        if (countError) throw countError;

        if (!withinLimit(count ?? 0, limit)) {
          return {
            error: `Your plan allows up to ${limit} issues. Upgrade to Pro for unlimited issues.`,
          };
        }
      }
    }
  } catch (error) {
    console.error("[issues] Plan check failed:", error);
    return { error: "Could not create the issue. Please try again." };
  }

  const id = crypto.randomUUID();
  const description = input.description?.trim() || null;
  // A large, ever-increasing value drops new issues at the bottom of their column.
  const position = Date.now();

  try {
    const { error } = await supabase.from("issues").insert({
      id,
      team_id: input.teamId,
      project_id: input.projectId ?? null,
      cycle_id: input.cycleId ?? null,
      creator_id: user.id,
      title,
      description,
      status: input.status,
      priority: input.priority,
      position,
    });
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to create issue:", error);
    return { error: "Could not create the issue. Please try again." };
  }

  const now = new Date().toISOString();
  const issue: Issue = {
    id,
    team_id: input.teamId,
    project_id: input.projectId ?? null,
    cycle_id: input.cycleId ?? null,
    creator_id: user.id,
    assignee_id: null,
    title,
    description,
    status: input.status,
    priority: input.priority,
    position,
    created_at: now,
    updated_at: now,
  };
  return { success: true, issue };
}

/** Updates an issue's priority. */
export async function updateIssuePriority(
  issueId: string,
  priority: IssuePriority,
): Promise<ActionResult> {
  if (!issueId || !ALL_PRIORITIES.includes(priority)) {
    return { error: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase
      .from("issues")
      .update({ priority })
      .eq("id", issueId);
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to update priority:", error);
    return { error: "Could not update the issue. Please try again." };
  }

  return { success: true };
}

/** Assigns (or unassigns, when assigneeId is null) an issue. */
export async function updateIssueAssignee(
  issueId: string,
  assigneeId: string | null,
): Promise<ActionResult> {
  if (!issueId) return { error: "Invalid request." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase
      .from("issues")
      .update({ assignee_id: assigneeId })
      .eq("id", issueId);
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to update assignee:", error);
    return { error: "Could not update the issue. Please try again." };
  }

  return { success: true };
}

/** Updates an issue's project. */
export async function updateIssueProject(
  issueId: string,
  projectId: string | null,
): Promise<ActionResult> {
  if (!issueId) return { error: "Invalid request." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase
      .from("issues")
      .update({ project_id: projectId })
      .eq("id", issueId);
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to update project:", error);
    return { error: "Could not update the issue. Please try again." };
  }

  return { success: true };
}

/** Updates an issue's cycle. */
export async function updateIssueCycle(
  issueId: string,
  cycleId: string | null,
): Promise<ActionResult> {
  if (!issueId) return { error: "Invalid request." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase
      .from("issues")
      .update({ cycle_id: cycleId })
      .eq("id", issueId);
    if (error) throw error;
  } catch (error) {
    console.error("[issues] Failed to update cycle:", error);
    return { error: "Could not update the issue. Please try again." };
  }

  return { success: true };
}

/** Adds a comment to an issue and refreshes the issue page. */
export async function addComment(
  issueId: string,
  body: string,
  orgId: string,
): Promise<ActionResult> {
  const trimmed = body?.trim();
  if (!issueId || !trimmed) {
    return { error: "A comment can't be empty." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    const { error } = await supabase.from("comments").insert({
      issue_id: issueId,
      author_id: user.id,
      body: trimmed,
    });
    if (error) throw error;
  } catch (error) {
    console.error("[comments] Failed to add comment:", error);
    return { error: "Could not post your comment. Please try again." };
  }

  revalidatePath(`/organization/${orgId}/issues/${issueId}`);
  return { success: true };
}

/**
 * Switches the active organization. Validates membership through RLS (the org
 * is only returned if the user belongs to it) before writing the cookie, so a
 * user can never activate — let alone see — another tenant's org.
 */
export async function switchOrganization(orgId: string): Promise<void> {
  if (!orgId) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: org } = await supabase
    .from("organizations")
    .select("id")
    .eq("id", orgId)
    .maybeSingle();

  if (org) {
    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ORG_COOKIE, orgId, ORG_COOKIE_OPTIONS);
  }

  redirect(`/organization/${orgId}`);
}

/**
 * Creates a brand-new organization (the trigger enrolls the user as owner),
 * gives it a default team, and switches to it. Its data is isolated by RLS.
 */
export async function createOrganization(name: string): Promise<ActionResult> {
  const trimmed = name?.trim();
  if (!trimmed) return { error: "An organization name is required." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const orgId = crypto.randomUUID();
  const teamId = crypto.randomUUID();

  try {
    const { error: orgError } = await supabase.from("organizations").insert({
      id: orgId,
      name: trimmed,
      slug: `org-${crypto.randomUUID().slice(0, 8)}`,
      owner_id: user.id,
    });
    if (orgError) throw orgError;

    const { error: teamError } = await supabase.from("teams").insert({
      id: teamId,
      organization_id: orgId,
      name: "General",
      key: "GEN",
    });
    if (teamError) throw teamError;
  } catch (error) {
    console.error("[org] Failed to create organization:", error);
    return { error: "Could not create the organization. Please try again." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_ORG_COOKIE, orgId, ORG_COOKIE_OPTIONS);
  redirect(`/organization/${orgId}`);
}

// Sign-out lives in a route handler (app/auth/signout) rather than a server
// action: an action that clears auth cookies returned a malformed response
// under Turbopack, hanging the UI. See that file for details.

export async function createProject(
  organizationId: string,
  name: string,
  description?: string,
): Promise<ActionResult<{ id: string }>> {
  const trimmed = name?.trim();
  if (!trimmed) return { error: "A project name is required." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized." };

  // Plan gating: enforce the project cap for the org's tier (Free = 2).
  try {
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("plan")
      .eq("id", organizationId)
      .maybeSingle();
    if (orgError) throw orgError;

    const limit = planConfig(org?.plan).limits.projects;
    if (Number.isFinite(limit)) {
      const { count, error: countError } = await supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId);
      if (countError) throw countError;

      if (!withinLimit(count ?? 0, limit)) {
        return {
          error: `Your plan allows up to ${limit} projects. Upgrade to Pro for unlimited projects.`,
        };
      }
    }
  } catch (error) {
    console.error("[project] Plan check failed:", error);
    return { error: "Could not create the project. Please try again." };
  }

  const id = crypto.randomUUID();
  try {
    const { error } = await supabase.from("projects").insert({
      id,
      organization_id: organizationId,
      name: trimmed,
      slug: `prj-${crypto.randomUUID().slice(0, 8)}`,
      description: description?.trim() || null,
    });
    if (error) throw error;
  } catch (error) {
    console.error("[project] Failed to create project:", error);
    return { error: "Could not create the project. Please try again." };
  }

  revalidatePath(`/organization/${organizationId}`, "layout");
  return { success: true, data: { id } };
}

/** How long a freshly created cycle runs, in days. */
const CYCLE_LENGTH_DAYS = 14;

/**
 * Creates the next cycle (sprint) for a team and returns it so the board can
 * show it instantly. The number auto-increments per team and the window runs
 * back-to-back with the previous cycle (Linear-style). RLS
 * (private.can_access_team) is the hard backstop: a user can only ever create a
 * cycle in a team they belong to, so a cycle can never be added to another org.
 */
export async function createCycle(
  teamId: string,
  name?: string,
): Promise<{ success: true; cycle: Cycle } | { error: string }> {
  if (!teamId) return { error: "A team is required." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const id = crypto.randomUUID();

  try {
    // Derive the next number and start date from the team's latest cycle.
    const { data: last, error: lastError } = await supabase
      .from("cycles")
      .select("number, ends_at")
      .eq("team_id", teamId)
      .order("number", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw lastError;

    const number = (last?.number ?? 0) + 1;
    const startsAt = last?.ends_at ? new Date(last.ends_at) : new Date();
    const endsAt = new Date(
      startsAt.getTime() + CYCLE_LENGTH_DAYS * 24 * 60 * 60 * 1000,
    );
    const cycleName = name?.trim() || `Cycle ${number}`;

    const { error } = await supabase.from("cycles").insert({
      id,
      team_id: teamId,
      name: cycleName,
      number,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    });
    if (error) throw error;

    const now = new Date().toISOString();
    const cycle: Cycle = {
      id,
      team_id: teamId,
      name: cycleName,
      number,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      created_at: now,
      updated_at: now,
    };
    return { success: true, cycle };
  } catch (error) {
    console.error("[cycles] Failed to create cycle:", error);
    return { error: "Could not create the cycle. Please try again." };
  }
}

/**
 * Starts a Pro upgrade for the active org via PayTabs. Creates a hosted payment
 * page and returns its URL; the org is only flipped to Pro by the PayTabs
 * callback (app/api/paytabs/callback) AFTER the payment is verified. Per-seat
 * pricing is computed from the org's current member count.
 */
export async function startProUpgrade(): Promise<
  { success: true; url: string } | { error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const cfg = getPayTabsConfig();
  if (!cfg) {
    return {
      error:
        "Billing isn't configured yet. Add your PayTabs keys to .env.local to enable upgrades.",
    };
  }

  // Resolve the active org the same way the board/billing page do: the
  // active-org cookie if present, otherwise the user's first org. This makes
  // the upgrade work even before that cookie has ever been set.
  const orgs = await getUserOrganizations();
  const activeOrg = await resolveActiveOrg(orgs);
  if (!activeOrg) return { error: "No active organization to upgrade." };
  if (activeOrg.plan === "pro") {
    return { error: "This organization is already on Pro." };
  }
  const orgId = activeOrg.id;

  try {
    const { count: seatCount } = await supabase
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId);

    const amount = monthlyTotal("pro", Math.max(seatCount ?? 1, 1));
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    const page = await createHostedPaymentPage(cfg, {
      cartId: `${orgId}:${Date.now()}`,
      amount,
      // Must be a currency the PayTabs profile supports (e.g. TRY for a
      // Türkiye profile). Plan prices are defined in USD; override per account.
      currency: process.env.PAYTABS_CURRENCY || "USD",
      description: `Pro plan — ${activeOrg.name}`,
      callbackUrl: `${appUrl}/api/paytabs/callback`,
      returnUrl: `${appUrl}/settings/billing?status=processing`,
      orgId,
      customer: { name: user.email ?? "Customer", email: user.email ?? "" },
    });

    return { success: true, url: page.redirectUrl };
  } catch (error) {
    console.error("[billing] Failed to start upgrade:", error);
    return { error: "Could not start the upgrade. Please try again." };
  }
}

/**
 * AI Agent (Pro): turns a short brief into a structured issue draft via Gemini.
 * Gated server-side on the org's plan — Free orgs get a clear upgrade message,
 * so the feature can't be reached even if the UI affordance is bypassed.
 */
export async function generateIssueDraft(input: {
  teamId: string;
  prompt: string;
}): Promise<{ success: true; draft: IssueDraft } | { error: string }> {
  const prompt = input.prompt?.trim();
  if (!input.teamId || !prompt) {
    return { error: "Describe the issue you want to generate." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    // Resolve the org from the team and gate AI on its plan.
    const { data: team, error: teamError } = await supabase
      .from("teams")
      .select("organization_id")
      .eq("id", input.teamId)
      .maybeSingle();
    if (teamError) throw teamError;
    if (!team?.organization_id) return { error: "Team not found." };

    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("plan")
      .eq("id", team.organization_id)
      .maybeSingle();
    if (orgError) throw orgError;

    if (!aiEnabled(org?.plan)) {
      return {
        error: "AI issue generation is a Pro feature. Upgrade to Pro to use it.",
      };
    }

    const draft = await generateIssueDraftFromPrompt(prompt);
    return { success: true, draft };
  } catch (error) {
    console.error("[ai] Failed to generate issue draft:", error);
    return { error: "Could not generate the issue. Please try again." };
  }
}
