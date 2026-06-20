import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRightIcon,
  CheckIcon,
  KanbanIcon,
  LayersIcon,
  MailIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ZapIcon,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getUserOrganizations, resolveActiveOrg } from "@/lib/active-org";
import { PLANS, formatLimit } from "@/lib/plans";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const orgs = await getUserOrganizations();
    const activeOrg = await resolveActiveOrg(orgs);
    if (activeOrg) redirect(`/organization/${activeOrg.id}`);
    redirect("/onboarding");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar isLoggedIn={!!user} />
      <HeroSection />
      <FeaturesSection />
      <PricingSection />
      <ContactSection />
      <Footer />
    </div>
  );
}

function Navbar({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur-sm">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold text-lg">
          <KanbanIcon className="size-5 text-primary" />
          Projex
        </Link>
        <div className="hidden items-center gap-6 md:flex">
          <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            Features
          </a>
          <a href="#pricing" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            Pricing
          </a>
          <a href="#contact" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            Contact Us
          </a>
        </div>
        <div className="flex items-center gap-3">
          {isLoggedIn ? (
            <Button render={<Link href="/" />} size="sm">
              Go to App
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" render={<Link href="/login" />}>
                Sign in
              </Button>
              <Button size="sm" render={<Link href="/login" />}>
                Get Started
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

function HeroSection() {
  return (
    <section className="flex flex-col items-center gap-6 px-4 pt-24 pb-16 text-center sm:px-6 md:pt-32 md:pb-24">
      <Badge variant="secondary" className="gap-1.5">
        <SparklesIcon className="size-3.5" />
        AI-Powered Project Management
      </Badge>
      <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
        Plan, track, and ship
        <br />
        <span className="text-primary">faster than ever</span>
      </h1>
      <p className="max-w-xl text-lg text-muted-foreground">
        Projex is the streamlined project management tool for modern teams.
        Real-time Kanban boards, AI issue generation, and multi-tenant
        workspaces — all in one place.
      </p>
      <div className="flex gap-3 pt-2">
        <Button size="lg" render={<Link href="/login" />}>
          Start for Free
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
        <Button variant="outline" size="lg" render={<a href="#features" />}>
          See Features
        </Button>
      </div>
    </section>
  );
}

const FEATURES = [
  {
    icon: KanbanIcon,
    title: "Kanban Boards",
    description:
      "Drag-and-drop cards across customizable columns. Organize work the way your team thinks.",
  },
  {
    icon: ZapIcon,
    title: "Real-time Sync",
    description:
      "Every change broadcasts instantly. No more refreshing — your board is always up to date.",
  },
  {
    icon: SparklesIcon,
    title: "AI Issue Generation",
    description:
      "Describe what you need in plain language and let AI draft structured issues for you.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Tenant Isolation",
    description:
      "Row-level security ensures every organization's data is completely isolated — by design.",
  },
  {
    icon: LayersIcon,
    title: "Projects & Cycles",
    description:
      "Group issues into projects and plan sprints with auto-numbered cycles.",
  },
  {
    icon: ZapIcon,
    title: "Lightning Fast",
    description:
      "Server-rendered pages with optimistic updates. The UI never waits for the network.",
  },
];

function FeaturesSection() {
  return (
    <section id="features" className="border-t bg-muted/30 px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Everything you need to ship
          </h2>
          <p className="mt-3 text-muted-foreground">
            Built for speed, designed for teams.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <CardHeader>
                <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/10">
                  <f.icon className="size-5 text-primary" />
                </div>
                <CardTitle className="text-base">{f.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed">
                  {f.description}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingSection() {
  const plans = Object.values(PLANS);
  return (
    <section id="pricing" className="border-t px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Simple, transparent pricing
          </h2>
          <p className="mt-3 text-muted-foreground">
            Start free. Upgrade when you need more.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {plans.map((plan) => (
            <Card
              key={plan.slug}
              className={plan.slug === "pro" ? "ring-2 ring-primary" : ""}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  {plan.slug === "pro" ? (
                    <Badge>Popular</Badge>
                  ) : null}
                </div>
                <CardDescription>
                  {plan.slug === "free" ? (
                    "Free forever for small teams."
                  ) : (
                    <>
                      ${plan.basePrice}/mo + ${plan.perSeatPrice}/seat
                    </>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <p className="text-3xl font-bold">
                  {plan.slug === "free" ? "$0" : `$${plan.basePrice}`}
                  <span className="text-sm font-normal text-muted-foreground">
                    /month
                  </span>
                </p>
                <ul className="flex flex-col gap-2 text-sm">
                  <PricingFeature>
                    {formatLimit(plan.limits.seats)} seats
                  </PricingFeature>
                  <PricingFeature>
                    {formatLimit(plan.limits.projects)} projects
                  </PricingFeature>
                  <PricingFeature>
                    {formatLimit(plan.limits.issues)} issues
                  </PricingFeature>
                  <PricingFeature enabled={plan.limits.ai}>
                    AI issue generation
                  </PricingFeature>
                </ul>
                <Button
                  variant={plan.slug === "pro" ? "default" : "outline"}
                  render={<Link href="/login" />}
                >
                  {plan.slug === "free" ? "Get Started" : "Start Pro Trial"}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingFeature({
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

function ContactSection() {
  return (
    <section id="contact" className="border-t bg-muted/30 px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Get in touch
        </h2>
        <p className="mt-3 text-muted-foreground">
          Have questions or need help getting started? We&apos;d love to hear
          from you.
        </p>
        <div className="mt-8 flex flex-col items-center gap-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <MailIcon className="size-5" />
            <a
              href="mailto:support@projex.dev"
              className="hover:text-foreground transition-colors"
            >
              support@projex.dev
            </a>
          </div>
          <Button variant="outline" size="lg" render={<a href="mailto:support@projex.dev" />}>
            Contact Support
          </Button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <KanbanIcon className="size-4" />
          Projex &copy; {new Date().getFullYear()}
        </div>
        <div className="flex gap-6 text-sm text-muted-foreground">
          <a href="#features" className="hover:text-foreground transition-colors">
            Features
          </a>
          <a href="#pricing" className="hover:text-foreground transition-colors">
            Pricing
          </a>
          <a href="#contact" className="hover:text-foreground transition-colors">
            Contact
          </a>
        </div>
      </div>
    </footer>
  );
}
