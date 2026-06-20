"use client";

import { useState, useTransition } from "react";
import {
  Building2Icon,
  CheckIcon,
  ChevronsUpDownIcon,
  PlusIcon,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createOrganization, switchOrganization } from "@/app/actions";
import type { PlanTier } from "@/lib/plans";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  plan: PlanTier;
};

export function OrgSwitcher({
  orgs,
  activeOrg,
}: {
  orgs: Organization[];
  activeOrg: Organization;
}) {
  const [switching, startSwitch] = useTransition();
  const [creating, startCreate] = useTransition();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");

  function handleSwitch(orgId: string) {
    if (orgId === activeOrg.id) return;
    startSwitch(() => {
      void switchOrganization(orgId);
    });
  }

  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error("An organization name is required.");
      return;
    }
    startCreate(async () => {
      const result = await createOrganization(name);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      setName("");
      setCreateOpen(false);
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={switching}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-2 font-semibold",
          )}
        >
          <Building2Icon data-icon="inline-start" />
          <span className="max-w-40 truncate">{activeOrg.name}</span>
          <ChevronsUpDownIcon className="text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Organizations</DropdownMenuLabel>
            {orgs.map((org) => (
              <DropdownMenuItem
                key={org.id}
                onClick={() => handleSwitch(org.id)}
              >
                <span className="flex-1 truncate">{org.name}</span>
                {org.id === activeOrg.id ? <CheckIcon /> : null}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setCreateOpen(true)}>
              <PlusIcon />
              New organization
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create organization</DialogTitle>
            <DialogDescription>
              Each organization keeps its data completely separate.
            </DialogDescription>
          </DialogHeader>
          <form id="create-org-form" onSubmit={handleCreate}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="org-name">Name</FieldLabel>
                <Input
                  id="org-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Acme Inc."
                  autoFocus
                  required
                />
              </Field>
            </FieldGroup>
          </form>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" form="create-org-form" disabled={creating}>
              {creating ? "Creating…" : "Create organization"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
