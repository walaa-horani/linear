"use client";

import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL_PRIORITIES, PRIORITY_CONFIG, type IssuePriority } from "@/lib/kanban";

export type Member = { id: string; full_name: string | null; email: string };

export const FILTER_ALL = "all";
export const FILTER_UNASSIGNED = "unassigned";

function memberName(member: Member, currentUserId: string) {
  const name = member.full_name || member.email || "Unknown";
  return member.id === currentUserId ? `${name} (you)` : name;
}

export function BoardFilters({
  members,
  currentUserId,
  priority,
  assignee,
  onPriorityChange,
  onAssigneeChange,
}: {
  members: Member[];
  currentUserId: string;
  priority: string;
  assignee: string;
  onPriorityChange: (value: string) => void;
  onAssigneeChange: (value: string) => void;
}) {
  const hasFilters = priority !== FILTER_ALL || assignee !== FILTER_ALL;

  function assigneeLabel(value: string) {
    if (value === FILTER_ALL) return "All assignees";
    if (value === FILTER_UNASSIGNED) return "Unassigned";
    const member = members.find((m) => m.id === value);
    return member ? memberName(member, currentUserId) : "All assignees";
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm text-muted-foreground">Filter</span>

      <Select
        value={priority}
        onValueChange={(value) => onPriorityChange(value ?? FILTER_ALL)}
      >
        <SelectTrigger size="sm" className="w-[150px]">
          <SelectValue>
            {(value) =>
              value === FILTER_ALL
                ? "All priorities"
                : PRIORITY_CONFIG[value as IssuePriority]?.label
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={FILTER_ALL}>All priorities</SelectItem>
          {ALL_PRIORITIES.map((value) => (
            <SelectItem key={value} value={value}>
              {PRIORITY_CONFIG[value].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={assignee}
        onValueChange={(value) => onAssigneeChange(value ?? FILTER_ALL)}
      >
        <SelectTrigger size="sm" className="w-[170px]">
          <SelectValue>{(value) => assigneeLabel(value as string)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={FILTER_ALL}>All assignees</SelectItem>
          <SelectItem value={FILTER_UNASSIGNED}>Unassigned</SelectItem>
          {members.map((member) => (
            <SelectItem key={member.id} value={member.id}>
              {memberName(member, currentUserId)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onPriorityChange(FILTER_ALL);
            onAssigneeChange(FILTER_ALL);
          }}
        >
          <XIcon data-icon="inline-start" />
          Clear
        </Button>
      ) : null}
    </div>
  );
}
