"use client";

import { CheckIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ColorPicker } from "@/components/shared/color-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BOARD_BACKGROUNDS, LIMITS, type BoardBackground } from "@/lib/constants";
import { TEMPLATE_KEYS, TEMPLATES, type TemplateKey } from "@/lib/templates";
import { cn } from "@/lib/utils";
import { createBoard } from "@/server/actions/boards";
import { BoardMiniature } from "./board-miniature";

/** Dialog to create a board: a title, a starting template and a background. */
export function CreateBoardDialog({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [templateKey, setTemplateKey] = useState<TemplateKey>("blank");
  const [background, setBackground] = useState<BoardBackground>(TEMPLATES.blank.background);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pickTemplate = (key: TemplateKey) => {
    setTemplateKey(key);
    setBackground(TEMPLATES[key].background);
    if (!title.trim() || TEMPLATE_KEYS.some((k) => TEMPLATES[k].name === title)) {
      setTitle(key === "blank" ? "" : TEMPLATES[key].name);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createBoard({ workspaceId, title, background, templateKey });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Board created");
      setOpen(false);
      router.push(`/b/${result.data.id}`);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg">
          <PlusIcon /> New board
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Create a board</DialogTitle>
            <DialogDescription>Pick a starting point. Lists, labels and cards can all be changed later.</DialogDescription>
          </DialogHeader>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Template</legend>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATE_KEYS.map((key) => {
                const template = TEMPLATES[key];
                const selected = key === templateKey;
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => pickTemplate(key)}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-2xl border p-2 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring",
                      selected && "border-foreground/60 bg-accent/40",
                    )}
                  >
                    <BoardMiniature
                      background={template.background}
                      cardsPerList={template.lists.map((list) => list.cards.length)}
                      className="h-20 rounded-lg p-2.5"
                    />
                    <div className="px-0.5">
                      <p className="text-sm font-medium">{template.name}</p>
                      <p className="line-clamp-1 text-xs text-muted-foreground">{template.description}</p>
                    </div>
                    {selected ? (
                      <CheckIcon className="absolute top-3 right-3 size-4 rounded-full bg-foreground p-0.5 text-background" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="board-title">Title</Label>
            <Input
              id="board-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              // A template fills in its own name; selecting it lets people type straight over it.
              onFocus={(e) => e.target.select()}
              placeholder="e.g. Q3 launch"
              maxLength={LIMITS.boardTitle}
              autoFocus
              required
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Background</legend>
            <ColorPicker label="Background" kind="bg" colors={BOARD_BACKGROUNDS} value={background} onChange={setBackground} />
          </fieldset>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !title.trim()}>
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Create board
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
