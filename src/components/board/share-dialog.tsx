"use client";

import { CheckIcon, CopyIcon, GlobeIcon, LockIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { setBoardSharing } from "@/server/actions/boards";
import { useBoard, useBoardContext, useCan } from "./board-provider";
import { updateBoardDto } from "./board-state";

/** Turns the read-only public link on or off, and copies it. */
export function ShareDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { store } = useBoardContext();
  const board = useBoard((s) => s.board);
  const canShare = useCan("board:share");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Only read while the dialog is open, which is always in the browser.
  const url = board.shareToken && open ? `${window.location.origin}/share/${board.shareToken}` : null;

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    const result = await setBoardSharing({ boardId: board.id, enabled });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    store.update((s) => updateBoardDto(s, result.data));
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share this board</DialogTitle>
          <DialogDescription>
            Invite people to the workspace to work together. A public link lets anyone look without signing in.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-3 rounded-lg border p-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
            {url ? <GlobeIcon className="size-4 text-brand" /> : <LockIcon className="size-4 text-muted-foreground" />}
          </span>
          <div className="min-w-0 flex-1">
            <label htmlFor="public-link" className="text-sm font-medium">
              Public read-only link
            </label>
            <p className="text-xs text-muted-foreground">
              {url ? "Anyone with the link can view this board and its whiteboard. They can't change anything." : "Only workspace members can see this board."}
            </p>
          </div>
          <Switch id="public-link" checked={Boolean(url)} disabled={!canShare || busy} onCheckedChange={(v) => void toggle(v)} />
        </div>

        {url ? (
          <div className="flex gap-2">
            <input
              readOnly
              value={url}
              aria-label="Public link"
              onFocus={(e) => e.target.select()}
              className="h-9 min-w-0 flex-1 rounded-md border bg-muted/50 px-3 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <Button onClick={() => void copy()} variant="outline">
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        ) : null}
        {!canShare ? <p className="text-xs text-muted-foreground">Only members and admins can change sharing.</p> : null}
        {url && canShare ? (
          <p className="text-xs text-muted-foreground">Turning the link off and on again creates a new link, so old copies stop working.</p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
