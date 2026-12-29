"use client";

import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS, type Role } from "@/lib/permissions";

type WorkspaceOption = { id: string; slug: string; name: string; imageUrl: string | null; role: Role };

function WorkspaceIcon({ workspace }: { workspace: Pick<WorkspaceOption, "name" | "imageUrl"> }) {
  return workspace.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- tiny avatar from Clerk's CDN
    <img src={workspace.imageUrl} alt="" className="size-5 rounded-md object-cover" />
  ) : (
    <span className="flex size-5 items-center justify-center rounded-md bg-foreground text-[11px] font-semibold text-background">
      {workspace.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Dropdown to jump between the workspaces you belong to, or create a new one. */
export function WorkspaceSwitcher({
  workspaces,
  current,
}: {
  workspaces: WorkspaceOption[];
  current: WorkspaceOption | null;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-8 max-w-[14rem] items-center gap-2 rounded-md px-2 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent">
        {current ? <WorkspaceIcon workspace={current} /> : null}
        <span className="truncate">{current?.name ?? "Workspaces"}</span>
        <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Workspaces</DropdownMenuLabel>
        {workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.id} asChild>
            <Link href={`/w/${workspace.slug}`} className="gap-2">
              <WorkspaceIcon workspace={workspace} />
              <span className="flex-1 truncate">{workspace.name}</span>
              <span className="text-xs text-muted-foreground">{ROLE_LABELS[workspace.role]}</span>
              {workspace.id === current?.id ? <CheckIcon className="size-4" /> : null}
            </Link>
          </DropdownMenuItem>
        ))}
        {workspaces.length > 0 ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem asChild>
          <Link href="/onboarding" className="gap-2">
            <PlusIcon className="size-4" />
            New workspace
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
