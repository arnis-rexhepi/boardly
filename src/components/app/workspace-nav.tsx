"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Tabs under the workspace name. */
export function WorkspaceNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/w/${slug}`, label: "Boards" },
    { href: `/w/${slug}/members`, label: "Members" },
  ] as const;
  return (
    <nav className="-mb-px flex gap-5" aria-label="Workspace">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href as `/w/${string}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-b-2 pb-2.5 text-sm font-medium transition-colors",
              active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
