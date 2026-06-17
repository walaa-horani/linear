"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createIssue } from "@/app/actions";
import {
  ALL_PRIORITIES,
  BOARD_COLUMNS,
  PRIORITY_CONFIG,
  STATUS_LABELS,
  type Issue,
  type IssuePriority,
  type IssueStatus,
} from "@/lib/kanban";

export function CreateIssueDialog({
  teamId,
  onCreated,
}: {
  teamId: string;
  onCreated: (issue: Issue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<IssueStatus>("backlog");
  const [priority, setPriority] = useState<IssuePriority>("no_priority");
  const [pending, startTransition] = useTransition();

  function reset() {
    setTitle("");
    setDescription("");
    setStatus("backlog");
    setPriority("no_priority");
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("A title is required.");
      return;
    }
    startTransition(async () => {
      const result = await createIssue({
        teamId,
        title,
        description,
        status,
        priority,
      });
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      onCreated(result.issue); // instant on this tab; Realtime covers others
      reset();
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <PlusIcon data-icon="inline-start" />
        New issue
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create issue</DialogTitle>
          <DialogDescription>Add a new task to your board.</DialogDescription>
        </DialogHeader>

        <form id="create-issue-form" onSubmit={handleSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="issue-title">Title</FieldLabel>
              <Input
                id="issue-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Issue title"
                autoFocus
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="issue-description">Description</FieldLabel>
              <Textarea
                id="issue-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add more detail…"
                rows={4}
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="issue-status">Status</FieldLabel>
                <Select
                  value={status}
                  onValueChange={(value) => setStatus(value as IssueStatus)}
                >
                  <SelectTrigger id="issue-status" className="w-full">
                    <SelectValue>
                      {(value) => STATUS_LABELS[value as IssueStatus]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {BOARD_COLUMNS.map((column) => (
                      <SelectItem key={column.status} value={column.status}>
                        {column.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="issue-priority">Priority</FieldLabel>
                <Select
                  value={priority}
                  onValueChange={(value) => setPriority(value as IssuePriority)}
                >
                  <SelectTrigger id="issue-priority" className="w-full">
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
              </Field>
            </div>
          </FieldGroup>
        </form>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" form="create-issue-form" disabled={pending}>
            {pending ? "Creating…" : "Create issue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
