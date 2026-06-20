import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { IssueMetaPanel } from "@/components/issue/issue-meta-panel";
import { CommentForm } from "@/components/issue/comment-form";

export const dynamic = "force-dynamic";

type CommentAuthor = { id: string; full_name: string | null; email: string };
type CommentWithAuthor = {
  id: string;
  body: string;
  created_at: string;
  author: CommentAuthor | null;
};

function getInitials(author: CommentAuthor | null): string {
  const source = author?.full_name || author?.email || "?";
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default async function IssueDetailPage({
  params,
}: {
  params: Promise<{ orgId: string; id: string }>;
}) {
  const { orgId, id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: issue, error: issueError } = await supabase
    .from("issues")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (issueError) {
    console.error("[issue] Failed to load issue:", issueError);
  }
  if (!issue) notFound();

  const { data: team } = await supabase
    .from("teams")
    .select("organization_id")
    .eq("id", issue.team_id)
    .single();
  const issueOrgId = team?.organization_id;

  if (issueOrgId !== orgId) notFound();

  const [commentsResult, membersResult, projectsResult, cyclesResult] =
    await Promise.all([
      supabase
        .from("comments")
        .select(
          "id, body, created_at, author:profiles!comments_author_id_fkey(id, full_name, email)",
        )
        .eq("issue_id", id)
        .order("created_at", { ascending: true }),
      supabase
        .from("organization_members")
        .select("profiles(id, full_name, email)")
        .eq("organization_id", orgId),
      supabase
        .from("projects")
        .select("*")
        .eq("organization_id", orgId)
        .order("name"),
      supabase
        .from("cycles")
        .select("*")
        .eq("team_id", issue.team_id)
        .order("starts_at", { ascending: false }),
    ]);

  if (commentsResult.error) {
    console.error("[issue] Failed to load comments:", commentsResult.error);
  }
  if (membersResult.error) {
    console.error("[issue] Failed to load members:", membersResult.error);
  }

  const comments = (commentsResult.data ??
    []) as unknown as CommentWithAuthor[];
  const members = (membersResult.data ?? [])
    .map(
      (m) =>
        m.profiles as {
          id: string;
          full_name: string | null;
          email: string;
        },
    )
    .filter(Boolean);
  members.sort((a, b) => (a.email || "").localeCompare(b.email || ""));

  const projects = projectsResult.data ?? [];
  const cycles = cyclesResult.data ?? [];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
      <div>
        <Button
          render={<Link href={`/organization/${orgId}`} />}
          variant="ghost"
          size="sm"
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Back to board
        </Button>
      </div>

      <div className="grid flex-1 gap-8 md:grid-cols-[1fr_280px]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {issue.title || "Untitled issue"}
            </h1>
            {issue.description ? (
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                {issue.description}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground italic">
                No description.
              </p>
            )}
          </div>

          <Separator />

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold">
              Comments
              {comments.length > 0 ? (
                <span className="text-muted-foreground">
                  {" "}
                  ({comments.length})
                </span>
              ) : null}
            </h2>

            <div className="flex flex-col gap-4">
              {comments.length > 0 ? (
                comments.map((comment) => (
                  <div key={comment.id} className="flex gap-3">
                    <Avatar size="sm">
                      <AvatarFallback>
                        {getInitials(comment.author)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">
                          {comment.author?.full_name ||
                            comment.author?.email ||
                            "Someone"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(comment.created_at)}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">
                        {comment.body}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  No comments yet. Start the conversation.
                </p>
              )}
            </div>

            <CommentForm issueId={issue.id} orgId={orgId} />
          </section>
        </div>

        <aside className="md:border-l md:pl-8">
          <IssueMetaPanel
            issue={issue}
            members={members}
            projects={projects}
            cycles={cycles}
            currentUserId={user.id}
          />
        </aside>
      </div>
    </div>
  );
}
