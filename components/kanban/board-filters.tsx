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
import { ALL_PRIORITIES, PRIORITY_CONFIG, type IssuePriority, type Project, type Cycle } from "@/lib/kanban";

export type Member = { id: string; full_name: string | null; email: string };

export const FILTER_ALL = "all";
export const FILTER_UNASSIGNED = "unassigned";

function memberName(member: Member, currentUserId: string) {
  const name = member.full_name || member.email || "Unknown";
  return member.id === currentUserId ? `${name} (you)` : name;
}

export function BoardFilters({
  members,
  projects,
  cycles,
  currentUserId,
  priority,
  assignee,
  project,
  cycle,
  onPriorityChange,
  onAssigneeChange,
  onProjectChange,
  onCycleChange,
}: {
  members: Member[];
  projects: Project[];
  cycles: Cycle[];
  currentUserId: string;
  priority: string;
  assignee: string;
  project: string;
  cycle: string;
  onPriorityChange: (value: string) => void;
  onAssigneeChange: (value: string) => void;
  onProjectChange: (value: string) => void;
  onCycleChange: (value: string) => void;
}) {
  const hasFilters =
    priority !== FILTER_ALL ||
    assignee !== FILTER_ALL ||
    project !== FILTER_ALL ||
    cycle !== FILTER_ALL;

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

      <Select
        value={project}
        onValueChange={(value) => onProjectChange(value ?? FILTER_ALL)}
      >
        <SelectTrigger size="sm" className="w-[150px]">
          <SelectValue>
            {(value) =>
              value === FILTER_ALL
                ? "All projects"
                : projects.find((p) => p.id === value)?.name ?? "Unknown Project"
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={FILTER_ALL}>All projects</SelectItem>
          {projects.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={cycle}
        onValueChange={(value) => onCycleChange(value ?? FILTER_ALL)}
      >
        <SelectTrigger size="sm" className="w-[150px]">
          <SelectValue>
            {(value) =>
              value === FILTER_ALL
                ? "All cycles"
                : cycles.find((c) => c.id === value)?.name ?? "Unknown Cycle"
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={FILTER_ALL}>All cycles</SelectItem>
          {cycles.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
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
            onProjectChange(FILTER_ALL);
            onCycleChange(FILTER_ALL);
          }}
        >
          <XIcon data-icon="inline-start" />
          Clear
        </Button>
      ) : null}
    </div>
  );
}
