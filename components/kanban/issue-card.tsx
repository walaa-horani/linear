"use client";

import { useState } from "react";
import Link from "next/link";
import { UserIcon } from "lucide-react";

import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { PRIORITY_CONFIG, type Issue, type IssueStatus } from "@/lib/kanban";
import { IssueStatusMenu } from "./issue-status-menu";

export function IssueCard({
  orgId,
  issue,
  onStatusChange,
  onReorder,
}: {
  orgId: string;
  issue: Issue;
  onStatusChange: (issueId: string, status: IssueStatus) => void;
  onReorder: (
    draggedId: string,
    targetId: string,
    place: "before" | "after",
  ) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [indicator, setIndicator] = useState<"before" | "after" | null>(null);

  // Rule 3: optional chaining + safe fallbacks for any field coming from the DB.
  const priority = PRIORITY_CONFIG[issue?.priority] ?? PRIORITY_CONFIG.no_priority;
  const title = issue?.title || "Untitled issue";
  const description = issue?.description?.trim();
  const isAssigned = Boolean(issue?.assignee_id);

  return (
    <div
      className="relative"
      onDragOver={(event) => {
        // Don't show an insertion line on the card being dragged.
        if (dragging) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const rect = event.currentTarget.getBoundingClientRect();
        setIndicator(
          event.clientY < rect.top + rect.height / 2 ? "before" : "after",
        );
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setIndicator(null);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        // Stop the column's "append" drop handler from also firing.
        event.stopPropagation();
        const draggedId = event.dataTransfer.getData("text/issue-id");
        const place = indicator ?? "before";
        setIndicator(null);
        if (draggedId) onReorder(draggedId, issue.id, place);
      }}
    >
      {indicator === "before" ? (
        <div className="absolute inset-x-1 -top-1 h-0.5 rounded-full bg-primary" />
      ) : null}

      <Card
        size="sm"
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData("text/issue-id", issue.id);
          event.dataTransfer.effectAllowed = "move";
          setDragging(true);
        }}
        onDragEnd={() => {
          setDragging(false);
          setIndicator(null);
        }}
        className={cn(
          "cursor-grab gap-2 ring-foreground/5 transition-shadow hover:ring-foreground/15 active:cursor-grabbing",
          dragging && "opacity-50",
        )}
      >
        <CardHeader>
          <CardTitle className="line-clamp-2 text-sm">
            {/* draggable={false} so dragging over the title still drags the card */}
            <Link
              href={`/organization/${orgId}/issues/${issue.id}`}
              draggable={false}
              className="hover:underline"
            >
              {title}
            </Link>
          </CardTitle>
          {description ? (
            <CardDescription className="line-clamp-2">
              {description}
            </CardDescription>
          ) : null}
        </CardHeader>
        <CardFooter className="justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant={priority.variant}>{priority.label}</Badge>
            {isAssigned ? (
              <Avatar size="sm">
                <AvatarFallback>
                  <UserIcon className="size-3.5" />
                </AvatarFallback>
              </Avatar>
            ) : null}
          </div>
          <IssueStatusMenu issue={issue} onStatusChange={onStatusChange} />
        </CardFooter>
      </Card>

      {indicator === "after" ? (
        <div className="absolute inset-x-1 -bottom-1 h-0.5 rounded-full bg-primary" />
      ) : null}
    </div>
  );
}
