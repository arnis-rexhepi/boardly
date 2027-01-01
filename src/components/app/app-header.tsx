import { LogoLink } from "@/components/shared/logo";
import { getCurrentUser, listMyWorkspaces } from "@/server/auth";
import { AccountButton } from "./account-button";
import { NotificationsBell } from "./notifications-bell";
import { SearchCommand } from "./search-command";
import { ThemeToggle } from "./theme-toggle";
import { TopBar } from "./top-bar";
import { WorkspaceSwitcher } from "./workspace-switcher";

/** The left side of the top bar: the logo and the workspace switcher. */
export async function AppBarStart({ workspaceId }: { workspaceId?: string }) {
  const user = await getCurrentUser();
  const workspaces = user ? await listMyWorkspaces(user.id) : [];
  const current = workspaces.find((w) => w.id === workspaceId) ?? null;

  return (
    <>
      <LogoLink href="/app" compact />
      <WorkspaceSwitcher workspaces={workspaces} current={current} />
    </>
  );
}

/** The right side of the top bar: search, notifications, theme and account. */
export async function AppBarEnd({ compactSearch = false }: { compactSearch?: boolean }) {
  const user = await getCurrentUser();
  return (
    <>
      <SearchCommand compact={compactSearch} />
      <NotificationsBell />
      <ThemeToggle />
      <AccountButton user={user} />
    </>
  );
}

/** Top bar of every signed-in page except boards, which add their own tools to it. */
export function AppHeader({ workspaceId }: { workspaceId?: string }) {
  return <TopBar start={<AppBarStart workspaceId={workspaceId} />} end={<AppBarEnd />} />;
}
