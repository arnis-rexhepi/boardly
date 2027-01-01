"use client";

import { UserButton } from "@clerk/nextjs";
import { useSyncExternalStore } from "react";
import { colorForUser } from "@/lib/colors";
import { initials } from "@/lib/names";

type Person = { id: string; name: string; imageUrl: string | null };

const neverChanges = () => () => {};

/** Clerk's account menu, with our initials and color for people without a photo. */
export function AccountButton({ user }: { user: Person | null }) {
  // Clerk can load before this part of the page is ready, and then draws something the server didn't.
  const inBrowser = useSyncExternalStore(neverChanges, () => true, () => false);
  return (
    <div className="ml-1 flex size-8 items-center justify-center">
      {inBrowser ? <UserButton appearance={{ elements: user && !user.imageUrl ? initialsAvatar(user) : undefined }} /> : null}
    </div>
  );
}

function initialsAvatar(user: Person) {
  return {
    avatarImage: "hidden",
    avatarBox: {
      backgroundColor: colorForUser(user.id),
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      "&::after": { content: JSON.stringify(initials(user.name)), color: "white", fontSize: "0.75rem", fontWeight: 600 },
    },
  };
}
