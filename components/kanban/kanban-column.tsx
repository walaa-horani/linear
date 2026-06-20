"use client";

import { useState } from "react";
import { InboxIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { IssueCard } from "./issue-card";
import type { Issue, IssueStatus } from "@/lib/kanban";

export function KanbanColumn({
  orgId,
  label,
  status,
  issues,
  onStatusChange,
  onReorder,
}: {
  orgId: string;
  label: string;
  status: IssueStatus;
  issues: Issue[];
  onStatusChange: (issueId: string, status: IssueStatus) => void;
  onReorder: (
    draggedId: string,
    targetId: string,
    place: "before" | "after",
  ) => void;
}) {
  const [isOver, setIsOver] = useState(false);
  const items = issues ?? [];

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsOver(false);
    const issueId = event.dataTransfer.getData("text/issue-id");
    if (issueId) onStatusChange(issueId, status);
  }

  return (
    <section
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }}
      onDragEnter={() => setIsOver(true)}
      onDragLeave={(event) => {
        // Ignore leave events fired while moving over child elements.
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setIsOver(false);
        }
      }}
      onDrop={handleDrop}
      className={cn(
        "flex h-full w-72 shrink-0 flex-col gap-3 rounded-xl bg-muted/40 p-3 transition-colors",
        isOver && "bg-muted ring-2 ring-primary/40",
      )}
    >
      <header className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-semibold">{label}</h2>
        <Badge variant="secondary">{items.length}</Badge>
      </header>

      <ScrollArea className="-mr-1 flex-1">
        {items.length > 0 ? (
          <div className="flex flex-col gap-2 pr-3">
            {items.map((issue) => (
              <IssueCard
                key={issue.id}
                orgId={orgId}
                issue={issue}
                onStatusChange={onStatusChange}
                onReorder={onReorder}
              />
            ))}
          </div>
        ) : (
          <Empty className="h-full border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <InboxIcon />
              </EmptyMedia>
              <EmptyTitle>No issues</EmptyTitle>
              <EmptyDescription>Nothing in {label} yet.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </ScrollArea>
    </section>
  );
}
