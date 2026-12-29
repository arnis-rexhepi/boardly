import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { AcceptInvite } from "@/components/workspace/accept-invite";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Join a workspace" };

/**
 * Where invitation emails lead. Clerk adds a ticket and says who is arriving.
 * Signed-out people sign in or sign up with the ticket, which also joins them.
 * The ticket doesn't work for someone who is already signed in, so they get a Join button.
 */
export default async function InvitePage({ searchParams }: PageProps<"/invite">) {
  const { __clerk_ticket: ticket, __clerk_status: status } = await searchParams;
  const joined = "/app?joined=1";
  // Clerk already added them on the way here.
  if (status === "complete") redirect(joined);

  const user = await getCurrentUser();
  if (user) return <AcceptInvite email={user.email} />;

  const params = new URLSearchParams({ redirect_url: joined });
  if (typeof ticket === "string" && typeof status === "string") {
    params.set("__clerk_ticket", ticket);
    params.set("__clerk_status", status);
  }
  redirect(`${status === "sign_up" ? "/sign-up" : "/sign-in"}?${params}` as Route);
}
