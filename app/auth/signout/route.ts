import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Signs the user out and redirects to the landing page.
 *
 * Implemented as a Route Handler rather than a Server Action on purpose: a
 * server action that both calls the auth server and clears the session cookies
 * returns a malformed (non-RSC) response under Turbopack, which surfaces on the
 * client as "An unexpected response was received from the server." and leaves
 * the UI hung. A route handler sets cookies and issues a redirect reliably, and
 * /auth/* is already treated as public by the middleware so the redirect to /
 * is never bounced back to /login.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  // scope: "local" only revokes the current session. The default "global"
  // scope revokes every session for the user, which is the slow/flaky part of
  // the auth-server round-trip and isn't what a single sign-out needs.
  await supabase.auth.signOut({ scope: "local" });

  // 303 forces the browser to follow with a GET, regardless of the POST.
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
}
