/**
 * Tenant-isolation test: proves no organization can read another org's data.
 *
 * Creates two real users (A and B), each with their own org/team/project/issue,
 * then asserts — under RLS, as each signed-in user — that neither can see the
 * other's rows. Cleans up everything it creates and exits non-zero on any leak.
 *
 * Run:  node scripts/test-isolation.mjs
 * Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
 *                      SUPABASE_SERVICE_ROLE_KEY
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// --- tiny .env.local loader (no dotenv dependency) ---------------------------
function loadEnv() {
  try {
    const raw = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    // .env.local optional if the vars are already in the environment.
  }
}
loadEnv();

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!URL_ || !ANON || !SERVICE) {
  console.error(
    "Missing env. Need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY in .env.local.",
  );
  process.exit(2);
}

const admin = createClient(URL_, SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let failures = 0;
function check(ok, msg) {
  console.log(`${ok ? "  PASS" : "  FAIL"}  ${msg}`);
  if (!ok) failures++;
}

async function createUser(tag) {
  const email = `isolation-${tag}-${randomUUID().slice(0, 8)}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  const client = createClient(URL_, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

/** Builds a full workspace (org → team → project → issue) as the given user. */
async function seedWorkspace(user, label) {
  const orgId = randomUUID();
  const teamId = randomUUID();
  const projectId = randomUUID();
  const issueId = randomUUID();

  let r = await user.client.from("organizations").insert({
    id: orgId,
    name: `Org ${label}`,
    slug: `iso-${label.toLowerCase()}-${randomUUID().slice(0, 8)}`,
    owner_id: user.id,
  });
  if (r.error) throw new Error(`seed org ${label}: ${r.error.message}`);

  r = await user.client
    .from("teams")
    .insert({ id: teamId, organization_id: orgId, name: "Eng", key: "ENG" });
  if (r.error) throw new Error(`seed team ${label}: ${r.error.message}`);

  r = await user.client.from("projects").insert({
    id: projectId,
    organization_id: orgId,
    name: `Project ${label}`,
    slug: `prj-${randomUUID().slice(0, 8)}`,
  });
  if (r.error) throw new Error(`seed project ${label}: ${r.error.message}`);

  r = await user.client.from("issues").insert({
    id: issueId,
    team_id: teamId,
    creator_id: user.id,
    title: `Secret issue ${label}`,
  });
  if (r.error) throw new Error(`seed issue ${label}: ${r.error.message}`);

  return { orgId, teamId, projectId, issueId };
}

async function count(client, table, column, value) {
  const { count: c, error } = await client
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(column, value);
  if (error) throw error;
  return c ?? 0;
}

async function main() {
  console.log("Tenant isolation test — creating two users...\n");
  const userA = await createUser("a");
  const userB = await createUser("b");

  const a = await seedWorkspace(userA, "A");
  const b = await seedWorkspace(userB, "B");

  console.log("Cross-org reads (each value MUST be 0):");
  check((await count(userB.client, "organizations", "id", a.orgId)) === 0, "B cannot see A's organization");
  check((await count(userB.client, "projects", "organization_id", a.orgId)) === 0, "B cannot see A's projects");
  check((await count(userB.client, "issues", "team_id", a.teamId)) === 0, "B cannot see A's issues");
  check((await count(userB.client, "teams", "organization_id", a.orgId)) === 0, "B cannot see A's teams");
  check((await count(userA.client, "organizations", "id", b.orgId)) === 0, "A cannot see B's organization");
  check((await count(userA.client, "issues", "team_id", b.teamId)) === 0, "A cannot see B's issues");

  console.log("\nOwn-org reads (sanity — MUST be 1):");
  check((await count(userA.client, "organizations", "id", a.orgId)) === 1, "A can see its own organization");
  check((await count(userB.client, "issues", "team_id", b.teamId)) === 1, "B can see its own issue");

  // Cleanup: remove orgs (cascades teams/issues/projects/members), then users.
  console.log("\nCleaning up...");
  await admin.from("organizations").delete().in("id", [a.orgId, b.orgId]);
  await admin.auth.admin.deleteUser(userA.id);
  await admin.auth.admin.deleteUser(userB.id);

  console.log(`\n${failures === 0 ? "ALL CHECKS PASSED ✅" : `${failures} CHECK(S) FAILED ❌`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("\nTest errored:", err.message ?? err);
  process.exit(1);
});
