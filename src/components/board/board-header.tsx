"use client";

import {
  ActivityIcon,
  ArchiveIcon,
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
import { TopBar, type TopBarSides } from "@/components/app/top-bar";
import { ColorPicker } from "@/components/shared/color-picker";
import { EditableText } from "@/components/shared/editable-text";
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

/** The top bar of a board: title, view switch, who's here, filters, sharing and board actions. */
export function BoardHeader({
  view,
  bar,
  onShowShortcuts,
}: {
  view: BoardViewName;
  bar: TopBarSides;
  onShowShortcuts: () => void;
}) {
  const { isPublic, shareToken } = useBoardContext();
  const board = useBoard((s) => s.board);
  const canUndoHere = useCan("board:edit") && view === "board";
  const [panel, setPanel] = useState<"activity" | "archive" | "share" | "delete" | null>(null);
  const base = shareToken ? `/share/${shareToken}` : `/b/${board.id}`;

  return (
    <>
      <TopBar {...bar}>
        <BoardTitle />
        {isPublic ? <Badge variant="secondary" className="max-sm:hidden">View only</Badge> : null}

        <nav aria-label="Board views" className="flex shrink-0 items-center gap-0.5">
          <ViewLink href={base} active={view === "board"} icon={KanbanSquareIcon}>
            Board
          </ViewLink>
          <ViewLink href={`${base}/whiteboard`} active={view === "whiteboard"} icon={StickyNoteIcon}>
            Whiteboard
          </ViewLink>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Viewers />
          {canUndoHere ? <UndoButtons /> : null}
          {view === "board" ? <FilterPopover /> : null}
          {!isPublic ? (
            <>
              <BoardMenu canUndoHere={canUndoHere} onOpen={setPanel} onShowShortcuts={onShowShortcuts} />
              <Button className="ml-1 font-bold max-sm:hidden" onClick={() => setPanel("share")}>
                Share
              </Button>
            </>
          ) : null}
        </div>
      </TopBar>

      {!isPublic ? (
        <>
          <ActivitySheet open={panel === "activity"} onOpenChange={(open) => setPanel(open ? "activity" : null)} />
          <ArchiveSheet open={panel === "archive"} onOpenChange={(open) => setPanel(open ? "archive" : null)} />
          <ShareDialog open={panel === "share"} onOpenChange={(open) => setPanel(open ? "share" : null)} />
          <ArchiveBoardDialog open={panel === "delete"} onOpenChange={(open) => setPanel(open ? "delete" : null)} />
        </>
      ) : null}
    </>
  );
}

/** Undo and redo. Phones have them in the board menu instead. */
function UndoButtons() {
  const { undo, redo } = useBoardContext();
  const { canUndo, canRedo } = useHistoryStatus();
  return (
    <div className="hidden sm:flex">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={undo} disabled={!canUndo} aria-label="Undo">
            <Undo2Icon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Undo (⌘Z)</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={redo} disabled={!canRedo} aria-label="Redo">
            <Redo2Icon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Redo (⇧⌘Z)</TooltipContent>
      </Tooltip>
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
        "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-white/15" : "text-white/75 hover:text-white",
      )}
    >
      <Icon className="size-4" />
      <span className="max-sm:sr-only">{children}</span>
    </Link>
  );
}

function BoardTitle() {
  const { dispatch } = useBoardContext();
  const board = useBoard((s) => s.board);
  return (
    <h1 className="flex min-w-0 text-lg font-bold sm:text-xl">
      <EditableText
        value={board.title}
        label="Board name"
        editable={useCan("board:edit")}
        maxLength={LIMITS.boardTitle}
        onSave={(title) => dispatch({ type: "updateBoard", input: { boardId: board.id, title } })}
        className="field-sizing-content truncate px-1.5 py-0.5"
      />
    </h1>
  );
}

/** Avatars of everyone else looking at this board right now. */
function Viewers() {
  const { others } = usePresence();
  if (others.length === 0) return null;
  return (
    <div role="group" aria-label={others.length === 1 ? "1 other person here" : `${others.length} other people here`}>
      <AvatarStack users={others} className="mr-1 [&>*]:ring-pine" />
    </div>
  );
}

function BoardMenu({
  canUndoHere,
  onOpen,
  onShowShortcuts,
}: {
  canUndoHere: boolean;
  onOpen: (panel: "activity" | "archive" | "share" | "delete") => void;
  onShowShortcuts: () => void;
}) {
  const { dispatch, undo, redo } = useBoardContext();
  const { canUndo, canRedo } = useHistoryStatus();
  const board = useBoard((s) => s.board);
  const me = useBoard((s) => s.me);
  const canEdit = useCan("board:edit");
  const canArchiveBoard = me?.role === "admin" || (me?.role === "member" && board.createdById === me.id);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Board menu">
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {/* Buttons that don't fit in the top bar of a phone. */}
        <div className="sm:hidden">
          <DropdownMenuItem onSelect={() => onOpen("share")}>
            <Share2Icon /> Share
          </DropdownMenuItem>
          {canUndoHere ? (
            <>
              <DropdownMenuItem disabled={!canUndo} onSelect={undo}>
                <Undo2Icon /> Undo
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!canRedo} onSelect={redo}>
                <Redo2Icon /> Redo
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuSeparator />
        </div>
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
            <DropdownMenuSubContent className="w-48 p-2.5">
              <ColorPicker
                label="Background"
                kind="bg"
                colors={BOARD_BACKGROUNDS}
                value={board.background}
                onChange={(background) => dispatch({ type: "updateBoard", input: { boardId: board.id, background } })}
                className="grid grid-cols-4"
              />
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
