import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { LogoMark } from "@/components/shared/logo";
import { getCurrentUser, listMyWorkspaces } from "@/server/auth";
import { NotificationsBell } from "./notifications-bell";
import { SearchCommand } from "./search-command";
import { ThemeToggle } from "./theme-toggle";
import { WorkspaceSwitcher } from "./workspace-switcher";

/** Top bar shown on every signed-in page: workspace switcher, search, inbox and account. */
export async function AppHeader({ workspaceId }: { workspaceId?: string }) {
  const user = await getCurrentUser();
  const workspaces = user ? await listMyWorkspaces(user.id) : [];
  const current = workspaces.find((w) => w.id === workspaceId) ?? null;

  return (
    <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-4">
      <Link href="/app" className="flex items-center rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Boardly home">
        <LogoMark className="size-6" />
      </Link>
      <span className="text-border select-none" aria-hidden>
        /
      </span>
      <WorkspaceSwitcher workspaces={workspaces} current={current} />
      <div className="ml-auto flex items-center gap-1">
        <SearchCommand />
        <NotificationsBell />
        <ThemeToggle />
        <div className="ml-1 flex size-8 items-center justify-center">
          <UserButton appearance={{ elements: { avatarBox: "size-7" } }} />
        </div>
      </div>
    </header>
  );
}
