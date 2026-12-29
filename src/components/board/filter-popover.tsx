"use client";

import { FilterIcon, SearchIcon, XIcon } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { activeFilterCount, EMPTY_FILTERS, UNASSIGNED, type CardFilters, type DueFilter } from "@/lib/filters";
import { cn } from "@/lib/utils";
import { shallowEqual, useBoard } from "./board-provider";
import { useBoardUi } from "./board-ui";

const DUE_OPTIONS: { value: DueFilter; label: string }[] = [
  { value: "overdue", label: "Overdue" },
  { value: "soon", label: "Due in the next week" },
  { value: "none", label: "No due date" },
  { value: "done", label: "Marked as done" },
];

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

/** Narrow the board down by keyword, label, member and due date. */
export function FilterPopover() {
  const { filters, setFilters } = useBoardUi();
  const labels = useBoard((s) => Object.values(s.labels), shallowEqual);
  const members = useBoard((s) => s.members);
  const count = activeFilterCount(filters);
  const set = (patch: Partial<CardFilters>) => setFilters({ ...filters, ...patch });

  return (
    <div className="flex items-center">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant={count ? "default" : "ghost"}
            size="sm"
            className={cn(count && "rounded-r-none")}
            aria-label={count ? `Filters, ${count} active` : "Filters"}
          >
            <FilterIcon />
            <span className="hidden sm:inline">Filter</span>
            {count ? <span className="rounded bg-white/20 px-1 text-[11px] tabular-nums">{count}</span> : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="max-h-(--radix-popover-content-available-height) w-80 space-y-4 overflow-y-auto p-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={filters.text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder="Filter cards by keyword"
              aria-label="Filter by keyword"
              className="h-8 w-full rounded-md border bg-card pr-2.5 pl-8 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <FilterGroup title="Members">
            <FilterOption checked={filters.memberIds.includes(UNASSIGNED)} onChange={() => set({ memberIds: toggle(filters.memberIds, UNASSIGNED) })}>
              <span className="flex size-6 items-center justify-center rounded-full border border-dashed text-[10px] text-muted-foreground">?</span>
              No members
            </FilterOption>
            {members
              .filter((m) => m.role !== "guest")
              .map((m) => (
                <FilterOption key={m.id} checked={filters.memberIds.includes(m.id)} onChange={() => set({ memberIds: toggle(filters.memberIds, m.id) })}>
                  <UserAvatar user={m} size="sm" />
                  <span className="truncate">{m.name}</span>
                </FilterOption>
              ))}
          </FilterGroup>

          <FilterGroup title="Due date">
            {DUE_OPTIONS.map((option) => (
              <FilterOption key={option.value} checked={filters.due.includes(option.value)} onChange={() => set({ due: toggle(filters.due, option.value) })}>
                {option.label}
              </FilterOption>
            ))}
          </FilterGroup>

          {labels.length > 0 ? (
            <FilterGroup title="Labels">
              {labels.map((label) => (
                <FilterOption key={label.id} checked={filters.labelIds.includes(label.id)} onChange={() => set({ labelIds: toggle(filters.labelIds, label.id) })}>
                  <span data-color={label.color} className="chip flex h-6 min-w-0 flex-1 items-center truncate rounded px-2 text-xs font-semibold">
                    {label.name}
                  </span>
                </FilterOption>
              ))}
            </FilterGroup>
          ) : null}
        </PopoverContent>
      </Popover>
      {count ? (
        <Button size="icon-sm" className="rounded-l-none border-l border-white/20" aria-label="Clear filters" onClick={() => setFilters(EMPTY_FILTERS)}>
          <XIcon />
        </Button>
      ) : null}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-0.5">
      <legend className="pb-1.5 text-xs font-semibold text-muted-foreground">{title}</legend>
      <div className="max-h-44 space-y-0.5 overflow-y-auto">{children}</div>
    </fieldset>
  );
}

function FilterOption({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 text-sm hover:bg-muted">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      {children}
    </label>
  );
}
