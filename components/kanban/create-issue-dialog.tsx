"use client";

import { useState, useTransition } from "react";
import { PlusIcon, SparklesIcon } from "lucide-react";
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
import { createIssue, generateIssueDraft } from "@/app/actions";
import {
  ALL_PRIORITIES,
  BOARD_COLUMNS,
  PRIORITY_CONFIG,
  STATUS_LABELS,
  type Issue,
  type Project,
  type Cycle,
  type IssuePriority,
  type IssueStatus,
} from "@/lib/kanban";

export function CreateIssueDialog({
  teamId,
  projects,
  cycles,
  aiEnabled = false,
  onCreated,
}: {
  teamId: string;
  projects: Project[];
  cycles: Cycle[];
  aiEnabled?: boolean;
  onCreated: (issue: Issue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<IssueStatus>("backlog");
  const [priority, setPriority] = useState<IssuePriority>("no_priority");
  const [projectId, setProjectId] = useState<string>("none");
  const [cycleId, setCycleId] = useState<string>("none");
  const [pending, startTransition] = useTransition();
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiPending, startAi] = useTransition();

  function reset() {
    setTitle("");
    setDescription("");
    setStatus("backlog");
    setPriority("no_priority");
    setProjectId("none");
    setCycleId("none");
    setAiPrompt("");
  }

  // AI Agent (Pro): fill the form fields from a one-line brief.
  function handleGenerate() {
    const brief = aiPrompt.trim();
    if (!brief) {
      toast.error("Describe the issue you want to generate.");
      return;
    }
    startAi(async () => {
      const res = await generateIssueDraft({ teamId, prompt: brief });
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      setTitle(res.draft.title);
      setDescription(res.draft.description);
      setStatus(res.draft.status);
      setPriority(res.draft.priority);
      toast.success("Draft generated — review and create.");
    });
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
        projectId: projectId === "none" ? null : projectId,
        cycleId: cycleId === "none" ? null : cycleId,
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

        {aiEnabled ? (
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <SparklesIcon className="size-4 text-primary" />
              Generate with AI
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Describe the work in a sentence — AI drafts the title, description,
              status, and priority for you to review.
            </p>
            <div className="mt-2 flex gap-2">
              <Input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Users can't reset their password from the login page"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleGenerate();
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleGenerate}
                disabled={aiPending}
              >
                <SparklesIcon data-icon="inline-start" />
                {aiPending ? "Generating…" : "Generate"}
              </Button>
            </div>
          </div>
        ) : null}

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
            <div className="grid grid-cols-2 gap-4 mt-4">
              <Field>
                <FieldLabel htmlFor="issue-project">Project</FieldLabel>
                <Select value={projectId} onValueChange={(val) => setProjectId(val ?? "none")}>
                  <SelectTrigger id="issue-project" className="w-full">
                    <SelectValue>
                      {(value) =>
                        value === "none"
                          ? "No project"
                          : projects.find((p) => p.id === value)?.name ?? "Unknown"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No project</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="issue-cycle">Cycle</FieldLabel>
                <Select value={cycleId} onValueChange={(val) => setCycleId(val ?? "none")}>
                  <SelectTrigger id="issue-cycle" className="w-full">
                    <SelectValue>
                      {(value) =>
                        value === "none"
                          ? "No cycle"
                          : cycles.find((c) => c.id === value)?.name ?? "Unknown"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No cycle</SelectItem>
                    {cycles.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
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
