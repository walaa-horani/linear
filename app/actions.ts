"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import {
  ALL_PRIORITIES,
  ALL_STATUSES,
  type Issue,
  type IssuePriority,
  type IssueStatus,
} from "@/lib/kanban";

type ActionResult = { success: true } | { error: string };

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

  // Pre-generate ids so we never chain an insert ".select()". Selecting an
  // inserted org back would fail RLS: its SELECT policy (is_org_member) is a
  // STABLE function that can't see the owner-membership the AFTER-INSERT trigger
  // creates within that same statement. Each insert below is its own
  // transaction, so the membership is committed and visible by the next call.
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

  revalidatePath("/");
  return { success: true };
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

  const id = crypto.randomUUID();
  const description = input.description?.trim() || null;
  // A large, ever-increasing value drops new issues at the bottom of their column.
  const position = Date.now();

  try {
    const { error } = await supabase.from("issues").insert({
      id,
      team_id: input.teamId,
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

/** Adds a comment to an issue and refreshes the issue page. */
export async function addComment(
  issueId: string,
  body: string,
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

  revalidatePath(`/issues/${issueId}`);
  return { success: true };
}

/** Signs the current user out and returns them to the login page. */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  try {
    await supabase.auth.signOut();
  } catch (error) {
    console.error("[auth] Sign out failed:", error);
  }
  redirect("/login");
}
