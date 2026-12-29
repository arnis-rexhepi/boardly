"use client";

import { CheckIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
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

/** Shows a template's lists as tiny columns. */
function TemplatePreview({ templateKey }: { templateKey: TemplateKey }) {
  const template = TEMPLATES[templateKey];
  return (
    <div data-bg={template.background} className="board-bg flex h-16 gap-1 overflow-hidden rounded-md p-1.5">
      {template.lists.slice(0, 5).map((list) => (
        <div key={list.title} className="flex w-full min-w-0 flex-col gap-0.5 rounded-[4px] bg-white/70 p-0.5 dark:bg-white/10">
          {Array.from({ length: Math.min(list.cards.length || 1, 3) }).map((_, i) => (
            <span key={i} className={cn("h-1.5 rounded-[2px] bg-white dark:bg-white/20", list.cards.length === 0 && "opacity-40")} />
          ))}
        </div>
      ))}
    </div>
  );
}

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
        <Button>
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
                      "relative space-y-2 rounded-lg border p-2 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring",
                      selected && "border-foreground/60 bg-accent/40",
                    )}
                  >
                    <TemplatePreview templateKey={key} />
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
            <div className="flex flex-wrap gap-2">
              {BOARD_BACKGROUNDS.map((bg) => (
                <button
                  type="button"
                  key={bg}
                  data-bg={bg}
                  onClick={() => setBackground(bg)}
                  aria-label={bg}
                  aria-pressed={bg === background}
                  className={cn(
                    "board-bg size-9 rounded-md border outline-none ring-offset-2 ring-offset-background transition-shadow focus-visible:ring-2 focus-visible:ring-ring",
                    bg === background && "ring-2 ring-foreground",
                  )}
                />
              ))}
            </div>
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
