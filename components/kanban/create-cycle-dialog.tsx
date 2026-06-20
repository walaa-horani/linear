"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { createCycle } from "@/app/actions";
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
import type { Cycle } from "@/lib/kanban";

export function CreateCycleDialog({
  teamId,
  onCreated,
}: {
  teamId: string;
  onCreated: (cycle: Cycle) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCycle(teamId, name);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success(`${res.cycle.name} created!`);
      onCreated(res.cycle); // instant on this tab
      setName("");
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 hidden md:flex"
          />
        }
      >
        <PlusIcon className="size-4" />
        New cycle
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create cycle</DialogTitle>
          <DialogDescription>
            Start a new sprint. The number and a two-week schedule are set
            automatically — you can leave the name blank.
          </DialogDescription>
        </DialogHeader>
        <form id="create-cycle-form" onSubmit={handleSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="cycle-name">Name (optional)</FieldLabel>
              <Input
                id="cycle-name"
                placeholder="e.g. Sprint 2"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" form="create-cycle-form" disabled={pending}>
            {pending ? "Creating…" : "Create cycle"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
