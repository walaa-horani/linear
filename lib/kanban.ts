import type { Database } from "@/lib/types/database.types";

export type Issue = Database["public"]["Tables"]["issues"]["Row"];
export type Project = Database["public"]["Tables"]["projects"]["Row"];
export type Cycle = Database["public"]["Tables"]["cycles"]["Row"];
export type IssueStatus = Database["public"]["Enums"]["issue_status"];
export type IssuePriority = Database["public"]["Enums"]["issue_priority"];

/** Every status in the schema (used by the status-change menu). */
export const ALL_STATUSES: readonly IssueStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
  "canceled",
];

export const STATUS_LABELS: Record<IssueStatus, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
  canceled: "Canceled",
};

/** Every priority in the schema (used by the priority select). */
export const ALL_PRIORITIES: readonly IssuePriority[] = [
  "no_priority",
  "urgent",
  "high",
  "medium",
  "low",
];

/**
 * The four columns requested for the board.
 * NOTE: the schema also defines "in_review" and "canceled" statuses; issues in
 * those states intentionally do not appear on this board.
 */
export const BOARD_COLUMNS: ReadonlyArray<{ status: IssueStatus; label: string }> = [
  { status: "backlog", label: "Backlog" },
  { status: "todo", label: "Todo" },
  { status: "in_progress", label: "In Progress" },
  { status: "done", label: "Done" },
];

type BadgeVariant = "default" | "secondary" | "destructive" | "outline";

export const PRIORITY_CONFIG: Record<
  IssuePriority,
  { label: string; variant: BadgeVariant }
> = {
  urgent: { label: "Urgent", variant: "destructive" },
  high: { label: "High", variant: "default" },
  medium: { label: "Medium", variant: "secondary" },
  low: { label: "Low", variant: "outline" },
  no_priority: { label: "No priority", variant: "outline" },
};

/**
 * Buckets issues by status. Defensive against null/undefined inputs and
 * unexpected status values (Rule 3: never crash on bad data).
 */
export function groupIssuesByStatus(
  issues: Issue[] | null | undefined,
): Record<IssueStatus, Issue[]> {
  const groups: Record<IssueStatus, Issue[]> = {
    backlog: [],
    todo: [],
    in_progress: [],
    in_review: [],
    done: [],
    canceled: [],
  };

  for (const issue of issues ?? []) {
    const status = issue?.status;
    if (status && groups[status]) {
      groups[status].push(issue);
    }
  }

  // Order each column by the manual `position` so drag-reordering sticks.
  for (const status of Object.keys(groups) as IssueStatus[]) {
    groups[status].sort((a, b) => (a?.position ?? 0) - (b?.position ?? 0));
  }

  return groups;
}
