"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Tabs between a workspace's pages. */
export function WorkspaceNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/w/${slug}`, label: "Boards" },
    { href: `/w/${slug}/members`, label: "People" },
  ] as const;
  return (
    <nav className="flex gap-6" aria-label="Workspace">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href as `/w/${string}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-t-sm border-b-4 pb-2.5 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              active ? "border-primary" : "border-transparent text-white/75 hover:text-white",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
