"use client";

import { useEffect, useState, useTransition } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { moveIssue, signOut } from "@/app/actions";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  BOARD_COLUMNS,
  groupIssuesByStatus,
  type Issue,
  type IssueStatus,
} from "@/lib/kanban";
import { KanbanColumn } from "./kanban-column";
import { CreateIssueDialog } from "./create-issue-dialog";
import {
  BoardFilters,
  FILTER_ALL,
  FILTER_UNASSIGNED,
  type Member,
} from "./board-filters";

type RealtimeStatus = "connecting" | "live" | "error";

export function KanbanBoard({
  initialIssues,
  loadError = false,
  userEmail = "",
  teamId = null,
  members = [],
  currentUserId = "",
}: {
  initialIssues: Issue[];
  loadError?: boolean;
  userEmail?: string;
  teamId?: string | null;
  members?: Member[];
  currentUserId?: string;
}) {
  const [issues, setIssues] = useState<Issue[]>(initialIssues ?? []);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>("connecting");
  const [priorityFilter, setPriorityFilter] = useState<string>(FILTER_ALL);
  const [assigneeFilter, setAssigneeFilter] = useState<string>(FILTER_ALL);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    (async () => {
      // Authorize the realtime socket with the user's token so RLS-protected
      // postgres_changes are actually delivered to this client.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session) {
        await supabase.realtime.setAuth(session.access_token);
      }

      channel = supabase
        .channel("issues-board")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "issues" },
          (payload) => {
            setIssues((current) => {
              switch (payload.eventType) {
                case "INSERT": {
                  const inserted = payload.new as Issue;
                  if (current.some((issue) => issue.id === inserted.id)) {
                    return current;
                  }
                  return [...current, inserted];
                }
                case "UPDATE": {
                  const updated = payload.new as Issue;
                  return current.map((issue) =>
                    issue.id === updated.id ? updated : issue,
                  );
                }
                case "DELETE": {
                  const removedId = (payload.old as Partial<Issue>)?.id;
                  if (!removedId) return current;
                  return current.filter((issue) => issue.id !== removedId);
                }
                default:
                  return current;
              }
            });
          },
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setRealtimeStatus("live");
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setRealtimeStatus("error");
          }
        });
    })();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  // Persists a move optimistically: update this tab immediately, write to the
  // DB, and revert on failure. Realtime keeps every OTHER tab in sync.
  function persistMove(
    issueId: string,
    nextStatus: IssueStatus,
    nextPosition: number,
  ) {
    const target = issues.find((issue) => issue.id === issueId);
    if (!target) return;
    if (target.status === nextStatus && target.position === nextPosition) return;

    const prevStatus = target.status;
    const prevPosition = target.position;

    setIssues((current) =>
      current.map((issue) =>
        issue.id === issueId
          ? { ...issue, status: nextStatus, position: nextPosition }
          : issue,
      ),
    );

    startTransition(async () => {
      const result = await moveIssue(issueId, nextStatus, nextPosition);
      if ("error" in result) {
        setIssues((current) =>
          current.map((issue) =>
            issue.id === issueId
              ? { ...issue, status: prevStatus, position: prevPosition }
              : issue,
          ),
        );
        toast.error(result.error);
      }
    });
  }

  // The largest position in a column + 1 (so the card lands at the bottom).
  function endPositionFor(status: IssueStatus, excludeId?: string): number {
    const max = issues
      .filter((issue) => issue.status === status && issue.id !== excludeId)
      .reduce((acc, issue) => Math.max(acc, issue.position ?? 0), 0);
    return max + 1;
  }

  // Status dropdown / dropping on a column: move to the end of that column.
  function handleStatusChange(issueId: string, nextStatus: IssueStatus) {
    const target = issues.find((issue) => issue.id === issueId);
    if (!target || target.status === nextStatus) return;
    persistMove(issueId, nextStatus, endPositionFor(nextStatus, issueId));
  }

  // Dropping a card onto another card: insert before/after it (same or other
  // column), using a fractional position between its new neighbours.
  function handleReorder(
    draggedId: string,
    targetId: string,
    place: "before" | "after",
  ) {
    if (draggedId === targetId) return;
    const target = issues.find((issue) => issue.id === targetId);
    if (!target) return;
    const status = target.status;

    const column = issues
      .filter((issue) => issue.status === status && issue.id !== draggedId)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    const targetIdx = column.findIndex((issue) => issue.id === targetId);
    if (targetIdx === -1) return;

    const insertIdx = place === "before" ? targetIdx : targetIdx + 1;
    const before = column[insertIdx - 1];
    const after = column[insertIdx];

    let nextPosition: number;
    if (!before && !after) nextPosition = 1;
    else if (!before) nextPosition = (after.position ?? 0) - 1;
    else if (!after) nextPosition = (before.position ?? 0) + 1;
    else nextPosition = ((before.position ?? 0) + (after.position ?? 0)) / 2;

    persistMove(draggedId, status, nextPosition);
  }

  // A newly created issue shows up instantly here; Realtime INSERT (deduped by
  // id) covers other tabs.
  function handleIssueCreated(issue: Issue) {
    setIssues((current) =>
      current.some((existing) => existing.id === issue.id)
        ? current
        : [...current, issue],
    );
  }

  const visibleIssues = issues.filter((issue) => {
    if (priorityFilter !== FILTER_ALL && issue.priority !== priorityFilter) {
      return false;
    }
    if (assigneeFilter === FILTER_UNASSIGNED && issue.assignee_id) return false;
    if (
      assigneeFilter !== FILTER_ALL &&
      assigneeFilter !== FILTER_UNASSIGNED &&
      issue.assignee_id !== assigneeFilter
    ) {
      return false;
    }
    return true;
  });

  const grouped = groupIssuesByStatus(visibleIssues);

  return (
    <div className="flex h-dvh flex-col gap-4 p-4 md:p-6">
      <header className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight">Board</h1>
          <p className="text-sm text-muted-foreground">
            {issues.length} {issues.length === 1 ? "issue" : "issues"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {teamId ? (
            <CreateIssueDialog teamId={teamId} onCreated={handleIssueCreated} />
          ) : null}
          <RealtimeIndicator status={realtimeStatus} />
          {userEmail ? (
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {userEmail}
            </span>
          ) : null}
          <form action={signOut}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </header>

      {loadError ? (
        <Empty className="flex-1 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TriangleAlertIcon />
            </EmptyMedia>
            <EmptyTitle>Couldn&apos;t load issues</EmptyTitle>
            <EmptyDescription>
              Something went wrong. Please refresh the page to try again.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <BoardFilters
            members={members}
            currentUserId={currentUserId}
            priority={priorityFilter}
            assignee={assigneeFilter}
            onPriorityChange={setPriorityFilter}
            onAssigneeChange={setAssigneeFilter}
          />
          <div className="flex flex-1 gap-4 overflow-x-auto pb-2">
            {BOARD_COLUMNS.map((column) => (
              <KanbanColumn
                key={column.status}
                label={column.label}
                status={column.status}
                issues={grouped[column.status]}
                onStatusChange={handleStatusChange}
                onReorder={handleReorder}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function RealtimeIndicator({ status }: { status: RealtimeStatus }) {
  const config = {
    connecting: { label: "Connecting…", variant: "outline" as const },
    live: { label: "Live", variant: "secondary" as const },
    error: { label: "Offline", variant: "destructive" as const },
  }[status];

  return (
    <Badge variant={config.variant}>
      <span
        className={cn(
          "size-1.5 rounded-full bg-current",
          status === "connecting" && "animate-pulse",
        )}
      />
      {config.label}
    </Badge>
  );
}
