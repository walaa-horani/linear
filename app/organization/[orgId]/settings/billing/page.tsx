import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftIcon, CheckIcon } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getUserOrganizations } from "@/lib/active-org";
import {
  PLANS,
  planConfig,
  formatLimit,
  isPro,
  isUnlimited,
  monthlyTotal,
} from "@/lib/plans";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UpgradeButton } from "@/components/billing/upgrade-button";

export const dynamic = "force-dynamic";

export default async function BillingPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const orgs = await getUserOrganizations();
  const activeOrg = orgs.find((o) => o.id === orgId) ?? null;
  if (!activeOrg) redirect("/");

  const plan = activeOrg.plan;
  const cfg = planConfig(plan);

  let projectCount = 0;
  let issueCount = 0;
  let seatCount = 0;
  try {
    const { data: teams } = await supabase
      .from("teams")
      .select("id")
      .eq("organization_id", activeOrg.id);
    const teamIds = (teams ?? []).map((t) => t.id);

    const [projectsRes, membersRes] = await Promise.all([
      supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", activeOrg.id),
      supabase
        .from("organization_members")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", activeOrg.id),
    ]);
    projectCount = projectsRes.count ?? 0;
    seatCount = membersRes.count ?? 0;

    if (teamIds.length > 0) {
      const { count } = await supabase
        .from("issues")
        .select("id", { count: "exact", head: true })
        .in("team_id", teamIds);
      issueCount = count ?? 0;
    }
  } catch (error) {
    console.error("[billing] Failed to load usage:", error);
  }

  const usage = [
    { label: "Seats", used: seatCount, limit: cfg.limits.seats },
    { label: "Projects", used: projectCount, limit: cfg.limits.projects },
    { label: "Issues", used: issueCount, limit: cfg.limits.issues },
  ];

  const proMonthly = monthlyTotal("pro", Math.max(seatCount, 1));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-6 md:p-10">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href={`/organization/${orgId}`} />}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Board
        </Button>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Billing &amp; Plan
          </h1>
          <p className="text-sm text-muted-foreground">
            {activeOrg.name} is on the{" "}
            <span className="font-medium text-foreground">{cfg.name}</span>{" "}
            plan.
          </p>
        </div>
        <Badge variant={isPro(plan) ? "default" : "secondary"}>
          {cfg.name}
        </Badge>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Usage</CardTitle>
          <CardDescription>
            What this organization is using against its plan limits.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {usage.map((row) => {
            const over = !isUnlimited(row.limit) && row.used >= row.limit;
            return (
              <div key={row.label} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{row.label}</p>
                <p className="mt-1 text-lg font-semibold">
                  {row.used}
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    / {formatLimit(row.limit)}
                  </span>
                </p>
                {over ? (
                  <p className="mt-1 text-xs text-destructive">Limit reached</p>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {Object.values(PLANS).map((p) => {
          const current = p.slug === plan;
          return (
            <Card key={p.slug} className={current ? "ring-2 ring-primary" : ""}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{p.name}</CardTitle>
                  {current ? <Badge variant="outline">Current</Badge> : null}
                </div>
                <CardDescription>
                  {p.slug === "free" ? (
                    "For getting started."
                  ) : (
                    <>
                      ${p.basePrice}/mo base + ${p.perSeatPrice}/seat
                    </>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <ul className="flex flex-col gap-2 text-sm">
                  <Feature>{formatLimit(p.limits.seats)} seats</Feature>
                  <Feature>{formatLimit(p.limits.projects)} projects</Feature>
                  <Feature>{formatLimit(p.limits.issues)} issues</Feature>
                  <Feature enabled={p.limits.ai}>AI issue generation</Feature>
                </ul>

                {p.slug === "pro" && !isPro(plan) ? (
                  <div className="flex flex-col gap-1">
                    <UpgradeButton />
                    <p className="text-xs text-muted-foreground">
                      ≈ ${proMonthly}/mo at {Math.max(seatCount, 1)} seat
                      {Math.max(seatCount, 1) === 1 ? "" : "s"}.
                    </p>
                  </div>
                ) : null}
                {current ? (
                  <Button variant="outline" disabled>
                    Your current plan
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Feature({
  children,
  enabled = true,
}: {
  children: React.ReactNode;
  enabled?: boolean;
}) {
  return (
    <li className="flex items-center gap-2">
      <CheckIcon
        className={
          enabled
            ? "size-4 text-primary"
            : "size-4 text-muted-foreground/40"
        }
      />
      <span className={enabled ? "" : "text-muted-foreground line-through"}>
        {children}
      </span>
    </li>
  );
}
