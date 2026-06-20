"use client";

import { useState, useTransition } from "react";
import { BuildingIcon, RocketIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { createOrganization, seedDemoWorkspace } from "@/app/actions";

export function Onboarding() {
  const [orgName, setOrgName] = useState("");
  const [createPending, startCreate] = useTransition();
  const [seedPending, startSeed] = useTransition();

  const pending = createPending || seedPending;

  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = orgName.trim();
    if (!trimmed) {
      toast.error("Organization name is required.");
      return;
    }
    startCreate(async () => {
      const result = await createOrganization(trimmed);
      if (result && "error" in result) {
        toast.error(result.error);
      }
    });
  }

  function handleSeed() {
    startSeed(async () => {
      const result = await seedDemoWorkspace();
      if (result && "error" in result) {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <Empty className="max-w-md border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BuildingIcon />
          </EmptyMedia>
          <EmptyTitle>Create your organization</EmptyTitle>
          <EmptyDescription>
            Set up a new workspace for your team to start tracking issues.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex flex-col gap-4">
          <form onSubmit={handleCreate} className="flex gap-2">
            <Input
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Organization name"
              disabled={pending}
              autoFocus
            />
            <Button type="submit" disabled={pending || !orgName.trim()}>
              {createPending ? "Creating…" : "Create"}
            </Button>
          </form>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            or
            <div className="h-px flex-1 bg-border" />
          </div>
          <Button
            variant="outline"
            onClick={handleSeed}
            disabled={pending}
            className="w-full"
          >
            <RocketIcon data-icon="inline-start" />
            {seedPending ? "Creating…" : "Try with demo data"}
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
