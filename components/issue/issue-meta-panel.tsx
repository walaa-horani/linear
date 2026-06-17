"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  updateIssueAssignee,
  updateIssuePriority,
  updateIssueStatus,
} from "@/app/actions";
import {
  ALL_PRIORITIES,
  ALL_STATUSES,
  PRIORITY_CONFIG,
  STATUS_LABELS,
  type Issue,
  type IssuePriority,
  type IssueStatus,
} from "@/lib/kanban";

type Member = { id: string; full_name: string | null; email: string };

const UNASSIGNED = "unassigned";

function memberLabel(member: Member, currentUserId: string) {
  const name = member.full_name || member.email || "Unknown";
  return member.id === currentUserId ? `${name} (you)` : name;
}

export function IssueMetaPanel({
  issue,
  members,
  currentUserId,
}: {
  issue: Issue;
  members: Member[];
  currentUserId: string;
}) {
  const [status, setStatus] = useState<IssueStatus>(issue.status);
  const [priority, setPriority] = useState<IssuePriority>(issue.priority);
  const [assignee, setAssignee] = useState<string>(
    issue.assignee_id ?? UNASSIGNED,
  );
  const [, startTransition] = useTransition();

  function handleStatus(next: IssueStatus) {
    const previous = status;
    setStatus(next);
    startTransition(async () => {
      const result = await updateIssueStatus(issue.id, next);
      if ("error" in result) {
        setStatus(previous);
        toast.error(result.error);
      }
    });
  }

  function handlePriority(next: IssuePriority) {
    const previous = priority;
    setPriority(next);
    startTransition(async () => {
      const result = await updateIssuePriority(issue.id, next);
      if ("error" in result) {
        setPriority(previous);
        toast.error(result.error);
      }
    });
  }

  function handleAssignee(next: string) {
    const previous = assignee;
    setAssignee(next);
    startTransition(async () => {
      const result = await updateIssueAssignee(
        issue.id,
        next === UNASSIGNED ? null : next,
      );
      if ("error" in result) {
        setAssignee(previous);
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <MetaRow label="Status">
        <Select
          value={status}
          onValueChange={(value) => handleStatus(value as IssueStatus)}
        >
          <SelectTrigger className="w-full">
            <SelectValue>
              {(value) => STATUS_LABELS[value as IssueStatus]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {ALL_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </MetaRow>

      <MetaRow label="Priority">
        <Select
          value={priority}
          onValueChange={(value) => handlePriority(value as IssuePriority)}
        >
          <SelectTrigger className="w-full">
            <SelectValue>
              {(value) => PRIORITY_CONFIG[value as IssuePriority]?.label}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {ALL_PRIORITIES.map((value) => (
              <SelectItem key={value} value={value}>
                {PRIORITY_CONFIG[value].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </MetaRow>

      <MetaRow label="Assignee">
        <Select
          value={assignee}
          onValueChange={(value) => handleAssignee(value ?? UNASSIGNED)}
        >
          <SelectTrigger className="w-full">
            <SelectValue>
              {(value) =>
                value === UNASSIGNED
                  ? "Unassigned"
                  : (() => {
                      const member = members.find((m) => m.id === value);
                      return member
                        ? memberLabel(member, currentUserId)
                        : "Unassigned";
                    })()
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {memberLabel(member, currentUserId)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </MetaRow>
    </div>
  );
}

function MetaRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
