import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app/app-header";
import { RememberWorkspace } from "@/components/app/remember-workspace";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { AppError } from "@/server/errors";
import { requireWorkspaceBySlug } from "@/server/auth";

/** Shared frame for a workspace's pages: top bar, workspace name and tabs. */
export default async function WorkspaceLayout({ children, params }: LayoutProps<"/w/[slug]">) {
  const { slug } = await params;
  const access = await requireWorkspaceBySlug(slug, "board:view").catch((error) => {
    if (error instanceof AppError) notFound();
    throw error;
  });

  return (
    <>
      <AppHeader workspaceId={access.workspace.id} />
      <RememberWorkspace slug={access.workspace.slug} />
      <div className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-8 sm:px-6">
          <div className="flex items-center gap-3">
            {access.workspace.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- workspace logo from Clerk's CDN
              <img src={access.workspace.imageUrl} alt="" className="size-10 rounded-lg object-cover" />
            ) : (
              <span className="flex size-10 items-center justify-center rounded-lg bg-foreground text-lg font-semibold text-background">
                {access.workspace.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div>
              <h1 className="text-xl font-semibold tracking-tight">{access.workspace.name}</h1>
              <p className="text-xs text-muted-foreground">
                {access.role === "guest" ? "You have view-only access" : "Workspace"}
              </p>
            </div>
          </div>
          <WorkspaceNav slug={access.workspace.slug} />
        </div>
      </div>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </>
  );
}
