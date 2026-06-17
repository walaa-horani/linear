"use client";

import { ChevronDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ALL_STATUSES, STATUS_LABELS, type Issue, type IssueStatus } from "@/lib/kanban";

export function IssueStatusMenu({
  issue,
  onStatusChange,
}: {
  issue: Issue;
  onStatusChange: (issueId: string, status: IssueStatus) => void;
}) {
  const current = issue?.status;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(buttonVariants({ variant: "outline", size: "xs" }))}
      >
        {STATUS_LABELS[current] ?? "Status"}
        <ChevronDownIcon data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(next) => onStatusChange(issue.id, next as IssueStatus)}
        >
          {ALL_STATUSES.map((status) => (
            <DropdownMenuRadioItem key={status} value={status}>
              {STATUS_LABELS[status]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
