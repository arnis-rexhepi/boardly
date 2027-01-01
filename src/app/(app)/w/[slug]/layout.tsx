import { AppHeader } from "@/components/app/app-header";
import { RememberWorkspace } from "@/components/app/remember-workspace";
import { getMyWorkspace } from "@/server/page-data";

/** Shared frame for a workspace's pages: the top bar with the workspace's name. */
export default async function WorkspaceLayout({ children, params }: LayoutProps<"/w/[slug]">) {
  const { slug } = await params;
  const { workspace } = await getMyWorkspace(slug);

  return (
    <>
      <AppHeader workspaceId={workspace.id} />
      <RememberWorkspace slug={workspace.slug} />
      {children}
    </>
  );
}
