"use client";

import { useTransition } from "react";
import { SparklesIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { startProUpgrade } from "@/app/actions";

export function UpgradeButton({
  className,
  label = "Upgrade to Pro",
}: {
  className?: string;
  label?: string;
}) {
  const [pending, startTransition] = useTransition();

  function handleUpgrade() {
    startTransition(async () => {
      const res = await startProUpgrade();
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      // Hand off to the PayTabs hosted payment page.
      window.location.href = res.url;
    });
  }

  return (
    <Button onClick={handleUpgrade} disabled={pending} className={className}>
      <SparklesIcon data-icon="inline-start" />
      {pending ? "Redirecting…" : label}
    </Button>
  );
}
