import { OrganizationList } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app/app-header";

export const metadata: Metadata = { title: "Choose a workspace" };

/** Create your first workspace, or accept an invite to someone else's. */
export default function OnboardingPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center px-4 py-16">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Pick a workspace</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A workspace is your team’s home: its boards and the people who can see them. Create one, or join one you’ve
            been invited to.
          </p>
        </div>
        <OrganizationList
          hidePersonal
          afterCreateOrganizationUrl="/w/:slug"
          afterSelectOrganizationUrl="/w/:slug"
          appearance={{ elements: { rootBox: "w-full", cardBox: "w-full shadow-none border" } }}
        />
      </main>
    </>
  );
}
