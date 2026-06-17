"use client";

import { useTransition } from "react";
import { RocketIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { seedDemoWorkspace } from "@/app/actions";

export function Onboarding() {
  const [pending, startTransition] = useTransition();

  function handleSeed() {
    startTransition(async () => {
      const result = await seedDemoWorkspace();
      if (result && "error" in result) {
        toast.error(result.error);
      }
      // On success, the server action revalidates "/" and the board renders.
    });
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <Empty className="max-w-md border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <RocketIcon />
          </EmptyMedia>
          <EmptyTitle>Set up your workspace</EmptyTitle>
          <EmptyDescription>
            We&apos;ll create a demo organization, an Engineering team, and a
            handful of sample issues so you can see the board in action.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={handleSeed} disabled={pending}>
            {pending ? "Creating…" : "Create demo workspace"}
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
