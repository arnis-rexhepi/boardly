"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useBoard, useBoardContext } from "@/components/board/board-provider";
import { orderedLists } from "@/components/board/board-state";
import { ListSelect } from "@/components/board/list-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LIMITS } from "@/lib/constants";
import { createId } from "@/lib/ids";

/** Copies a note's text into a new card on the board. The note stays on the whiteboard. */
export function TurnIntoCardDialog({
  noteText,
  open,
  onOpenChange,
}: {
  noteText: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { dispatch, shareToken } = useBoardContext();
  const router = useRouter();
  const firstListId = useBoard((s) => orderedLists(s)[0]?.id);
  const boardId = useBoard((s) => s.board.id);
  const [listId, setListId] = useState<string | undefined>(undefined);
  const target = listId ?? firstListId;
  const title = noteText.trim().replace(/\s+/g, " ").slice(0, LIMITS.cardTitle);

  const create = () => {
    if (!target || !title) return;
    dispatch({ type: "createCard", input: { id: createId(), listId: target, title } });
    onOpenChange(false);
    toast.success("Card added to the board", {
      action: shareToken ? undefined : { label: "View", onClick: () => router.push(`/b/${boardId}` as `/b/${string}`) },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Turn note into a card</DialogTitle>
          <DialogDescription>A new card with this text is added to the end of the list you pick.</DialogDescription>
        </DialogHeader>
        <blockquote className="line-clamp-4 rounded-md border-l-4 border-(--note) bg-muted/50 px-3 py-2 text-sm" data-note="yellow">
          {title}
        </blockquote>
        {!target ? (
          <p className="text-sm text-muted-foreground">Add a list to the board first.</p>
        ) : (
          <ListSelect value={target} onChange={setListId} className="w-full" aria-label="List" />
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={create} disabled={!target || !title}>
            Create card
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
