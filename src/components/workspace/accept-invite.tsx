"use client";

import { useOrganizationList } from "@clerk/nextjs";
import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** The signed-in person's open invitations, each with a button to join. */
export function AcceptInvite({ email }: { email: string }) {
  const router = useRouter();
  const { isLoaded, userInvitations, setActive } = useOrganizationList({ userInvitations: true });
  const [joiningId, setJoiningId] = useState<string | null>(null);

  if (!isLoaded || userInvitations.isLoading) {
    return (
      <div className="w-full max-w-sm space-y-3" aria-label="Loading your invites">
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  const invitations = userInvitations.data ?? [];

  const join = async (invitation: (typeof invitations)[number]) => {
    setJoiningId(invitation.id);
    try {
      await invitation.accept();
      await setActive({ organization: invitation.publicOrganizationData.id });
      router.push("/app?joined=1");
    } catch {
      toast.error("Couldn't join. The invite may have been cancelled. Please try again.");
      setJoiningId(null);
      void userInvitations.revalidate?.();
    }
  };

  if (userInvitations.isError || invitations.length === 0) {
    return (
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          {userInvitations.isError ? "Couldn’t load your invites" : "No open invites"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {userInvitations.isError ? (
            "Check your connection and reload the page."
          ) : (
            <>
              You’re signed in as <span className="font-medium text-foreground">{email}</span>. The invite may be for a
              different address, already used, or cancelled.
            </>
          )}
        </p>
        <Button asChild className="mt-6">
          <Link href="/app">Go to your boards</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">You’re invited</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Join as <span className="font-medium text-foreground">{email}</span>.
      </p>
      <ul className="mt-6 divide-y rounded-xl border bg-card">
        {invitations.map((invitation) => (
          <li key={invitation.id} className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{invitation.publicOrganizationData.name}</span>
            <Button size="sm" disabled={joiningId !== null} onClick={() => join(invitation)}>
              {joiningId === invitation.id ? <Loader2Icon className="animate-spin" /> : null}
              Join
            </Button>
          </li>
        ))}
      </ul>
      <Button asChild variant="ghost" className="mt-4 -ml-2.5">
        <Link href="/app">Not now</Link>
      </Button>
    </div>
  );
}
