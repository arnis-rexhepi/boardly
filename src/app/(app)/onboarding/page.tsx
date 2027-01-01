import { OrganizationList } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app/app-header";
import { Page } from "@/components/app/page";

export const metadata: Metadata = { title: "Choose a workspace" };

/** Create your first workspace, or accept an invite to someone else's. */
export default function OnboardingPage() {
  return (
    <>
      <AppHeader />
      <Page
        title="Pick a workspace"
        text="A workspace is your team’s home: its boards and the people who can see them. Create one, or join one you’ve been invited to."
      >
        <div className="fill-with-clerk max-w-lg rounded-2xl bg-card p-4 sm:p-6">
          <OrganizationList
            hidePersonal
            afterCreateOrganizationUrl="/w/:slug"
            afterSelectOrganizationUrl="/w/:slug"
            // The page already has a title, and Clerk's made-up logos don't match ours.
            appearance={{ elements: { header: "hidden", organizationPreviewAvatarContainer: "hidden" } }}
          />
        </div>
      </Page>
    </>
  );
}
