import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LAST_WORKSPACE_COOKIE } from "@/lib/cookies";
import { getCurrentUser, listMyWorkspaces, syncMembershipsFromClerk } from "@/server/auth";
import { SIGN_IN_URL } from "@/lib/routes";

/**
 * Sends you to the workspace you used last, or to onboarding if you have none yet.
 * After accepting an invite (`?joined`), opens the workspace you just joined.
 */
export default async function AppHome({ searchParams }: PageProps<"/app">) {
  const user = await getCurrentUser();
  if (!user) redirect(SIGN_IN_URL);

  const justJoined = "joined" in (await searchParams);
  let workspaces = await listMyWorkspaces(user.id);
  // We may not have heard about a new membership yet, so ask Clerk.
  if (workspaces.length === 0 || justJoined) {
    await syncMembershipsFromClerk(user.id, { force: true });
    workspaces = await listMyWorkspaces(user.id);
  }
  if (workspaces.length === 0) redirect("/onboarding");

  const [{ orgSlug }, cookieStore] = await Promise.all([auth(), cookies()]);
  const lastUsed = cookieStore.get(LAST_WORKSPACE_COOKIE)?.value;
  const preferred = justJoined ? (orgSlug ?? lastUsed) : (lastUsed ?? orgSlug);
  const target = workspaces.find((w) => w.slug === preferred) ?? workspaces[0];
  redirect(`/w/${target.slug}`);
}
