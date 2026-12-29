"use client";

import {
  ActivityIcon,
  ArchiveIcon,
  CheckIcon,
  KanbanSquareIcon,
  KeyboardIcon,
  MoreHorizontalIcon,
  PaletteIcon,
  Redo2Icon,
  Share2Icon,
  StickyNoteIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AvatarStack } from "@/components/shared/user-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BOARD_BACKGROUNDS, LIMITS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { archiveBoard } from "@/server/actions/boards";
import { ActivitySheet, ArchiveSheet } from "./board-panels";
import { useBoard, useBoardContext, useCan, useHistoryStatus } from "./board-provider";
import { FilterPopover } from "./filter-popover";
import { usePresence } from "./realtime";
import { ShareDialog } from "./share-dialog";

export type BoardViewName = "board" | "whiteboard";

/** The bar above the board: title, view switch, who's here, filters, sharing and board actions. */
export function BoardHeader({ view, onShowShortcuts }: { view: BoardViewName; onShowShortcuts: () => void }) {
  const { isPublic, shareToken, undo, redo } = useBoardContext();
  const board = useBoard((s) => s.board);
  const canEdit = useCan("board:edit");
  const { canUndo, canRedo } = useHistoryStatus();
  const [panel, setPanel] = useState<"activity" | "archive" | "share" | "delete" | null>(null);
  const base = shareToken ? `/share/${shareToken}` : `/b/${board.id}`;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2.5 sm:px-6">
      <BoardTitle />
      {isPublic ? <Badge variant="secondary">View only</Badge> : null}

      <nav aria-label="Board views" className="flex items-center rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.06]">
        <ViewLink href={base} active={view === "board"} icon={KanbanSquareIcon}>
          Board
        </ViewLink>
        <ViewLink href={`${base}/whiteboard`} active={view === "whiteboard"} icon={StickyNoteIcon}>
          Whiteboard
        </ViewLink>
      </nav>

      <div className="ml-auto flex items-center gap-1">
        <Viewers />
        {canEdit && view === "board" ? (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" onClick={undo} disabled={!canUndo} aria-label="Undo">
                  <Undo2Icon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Undo (⌘Z)</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" onClick={redo} disabled={!canRedo} aria-label="Redo">
                  <Redo2Icon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Redo (⇧⌘Z)</TooltipContent>
            </Tooltip>
          </>
        ) : null}
        {view === "board" ? <FilterPopover /> : null}
        {!isPublic ? (
          <Button variant="secondary" size="sm" onClick={() => setPanel("share")}>
            <Share2Icon /> <span className="hidden sm:inline">Share</span>
          </Button>
        ) : null}
        {!isPublic ? (
          <BoardMenu
            onOpen={(next) => setPanel(next)}
            onShowShortcuts={onShowShortcuts}
          />
        ) : null}
      </div>

      {!isPublic ? (
        <>
          <ActivitySheet open={panel === "activity"} onOpenChange={(open) => setPanel(open ? "activity" : null)} />
          <ArchiveSheet open={panel === "archive"} onOpenChange={(open) => setPanel(open ? "archive" : null)} />
          <ShareDialog open={panel === "share"} onOpenChange={(open) => setPanel(open ? "share" : null)} />
          <ArchiveBoardDialog open={panel === "delete"} onOpenChange={(open) => setPanel(open ? "delete" : null)} />
        </>
      ) : null}
    </div>
  );
}

function ViewLink({
  href,
  active,
  icon: Icon,
  children,
}: {
  href: string;
  active: boolean;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href as `/b/${string}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-foreground/70 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        active && "bg-background text-foreground shadow-card",
      )}
    >
      <Icon className="size-3.5" />
      {children}
    </Link>
  );
}

function BoardTitle() {
  const { dispatch } = useBoardContext();
  const board = useBoard((s) => s.board);
  const canEdit = useCan("board:edit");
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(board.title);

  if (!editing || !canEdit) {
    return (
      <h1
        className={cn(
          "max-w-[60vw] truncate rounded-md px-1.5 py-0.5 text-lg font-semibold tracking-tight sm:max-w-md",
          canEdit && "cursor-text hover:bg-black/5 dark:hover:bg-white/5",
        )}
        onClick={() => {
          if (!canEdit) return;
          setValue(board.title);
          setEditing(true);
        }}
      >
        {board.title}
      </h1>
    );
  }

  const save = () => {
    setEditing(false);
    const title = value.trim();
    if (title && title !== board.title) dispatch({ type: "updateBoard", input: { boardId: board.id, title } });
  };

  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setEditing(false);
      }}
      maxLength={LIMITS.boardTitle}
      aria-label="Board name"
      className="h-8 w-72 max-w-[60vw] rounded-md border bg-card px-1.5 text-lg font-semibold tracking-tight outline-none focus:ring-2 focus:ring-ring"
    />
  );
}

/** Avatars of everyone else looking at this board right now. */
function Viewers() {
  const { others } = usePresence();
  if (others.length === 0) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="mr-1.5 flex items-center" aria-label={others.length === 1 ? "1 other person here" : `${others.length} other people here`}>
          <AvatarStack
            users={others.map((o) => ({ id: o.id, name: o.name, imageUrl: o.avatar }))}
            max={4}
            size="default"
            className="[&_[data-slot=avatar]]:ring-2 [&_[data-slot=avatar]]:ring-background"
          />
        </div>
      </TooltipTrigger>
      <TooltipContent>{others.map((o) => o.name).join(", ")}</TooltipContent>
    </Tooltip>
  );
}

function BoardMenu({
  onOpen,
  onShowShortcuts,
}: {
  onOpen: (panel: "activity" | "archive" | "delete") => void;
  onShowShortcuts: () => void;
}) {
  const { dispatch } = useBoardContext();
  const board = useBoard((s) => s.board);
  const me = useBoard((s) => s.me);
  const canEdit = useCan("board:edit");
  const canArchiveBoard = me?.role === "admin" || (me?.role === "member" && board.createdById === me.id);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Board menu">
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onSelect={() => onOpen("activity")}>
          <ActivityIcon /> Activity
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onOpen("archive")}>
          <ArchiveIcon /> Archived items
        </DropdownMenuItem>
        {canEdit ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <PaletteIcon /> Background
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="grid w-48 grid-cols-4 gap-1.5 p-2">
              {BOARD_BACKGROUNDS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  data-bg={bg}
                  aria-label={`${bg} background`}
                  aria-pressed={board.background === bg}
                  onClick={() => dispatch({ type: "updateBoard", input: { boardId: board.id, background: bg } })}
                  className="board-bg flex h-9 items-center justify-center rounded-md ring-1 ring-black/10 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {board.background === bg ? <CheckIcon className="size-4" /> : null}
                </button>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
        <DropdownMenuItem onSelect={onShowShortcuts}>
          <KeyboardIcon /> Keyboard shortcuts
        </DropdownMenuItem>
        {canArchiveBoard ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onOpen("delete")}>
              <Trash2Icon /> Archive board
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ArchiveBoardDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const board = useBoard((s) => s.board);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const result = await archiveBoard({ boardId: board.id });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`“${board.title}” was archived`);
    router.push(`/w/${result.data.workspaceSlug}` as `/w/${string}`);
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive “{board.title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            The board disappears for everyone in the workspace and its public link stops working. Its data is kept.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void confirm()}>
            Archive board
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
