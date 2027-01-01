"use client";

import { MoreHorizontalIcon, SmilePlusIcon } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { RelativeTime } from "@/components/shared/relative-time";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LIMITS, REACTION_EMOJIS } from "@/lib/constants";
import { createId } from "@/lib/ids";
import { mentionToken, splitMentions } from "@/lib/mentions";
import type { CardDetails, CommentDto, Member } from "@/lib/types";
import { cn } from "@/lib/utils";
import { createComment, deleteComment, editComment, toggleReaction } from "@/server/actions/comments";
import { useBoard, useFindPerson } from "../board-provider";
import type { CardDetailsApi } from "./use-card-details";

/** The box above the comments, for writing a new one. */
export function CommentComposer({ cardId, api }: { cardId: string; api: CardDetailsApi }) {
  const me = useBoard((s) => s.me);
  const findPerson = useFindPerson();

  const add = (body: string) => {
    const id = createId();
    const createdAt = new Date().toISOString();
    void api.run(createComment, { cardId, id, body }, (d) => ({
      ...d,
      comments: [{ id, authorId: me?.id ?? null, body, createdAt, editedAt: null, reactions: [] }, ...d.comments],
    }));
  };

  return (
    <div className="flex gap-3">
      <UserAvatar user={findPerson(me?.id)} size="sm" className="mt-1" />
      <CommentBox submitLabel="Comment" onSubmit={add} />
    </div>
  );
}

/**
 * Where a comment is written or edited. Typing "@" opens a member picker; picked names show as
 * "@Name" while typing and are turned into `@[Name](userId)` tokens on send, so the server knows
 * exactly who was mentioned.
 */
function CommentBox({
  initial = "",
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (body: string) => void;
  /** Set when editing. A new comment's box empties and folds up instead. */
  onCancel?: () => void;
}) {
  const members = useBoard((s) => s.members);
  const [{ text, picked }, setDraft] = useState(() => fromStored(initial));
  const [query, setQuery] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);
  const [open, setOpen] = useState(Boolean(onCancel));
  const textarea = useRef<HTMLTextAreaElement>(null);

  const matches =
    query === null ? [] : members.filter((m) => m.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6);

  const updateQuery = (value: string, caret: number) => {
    // An "@" at the start or after a space, followed by letters up to the caret.
    const match = /(?:^|\s)@([\p{L}\p{N}._-]{0,30})$/u.exec(value.slice(0, caret));
    setQuery(match ? match[1] : null);
    setHighlight(0);
  };

  const pick = (member: Member) => {
    const el = textarea.current;
    if (!el) return;
    const caret = el.selectionStart;
    const before = text.slice(0, caret).replace(/@[\p{L}\p{N}._-]*$/u, `@${member.name} `);
    // Shown at once, so the cursor is already behind the name when the next letter is typed.
    flushSync(() => {
      setDraft({ text: before + text.slice(caret), picked: { ...picked, [member.name]: member.id } });
      setQuery(null);
    });
    el.setSelectionRange(before.length, before.length);
  };

  const reset = () => {
    setDraft({ text: "", picked: {} });
    setOpen(false);
    // Leave the box, so clicking it again opens it with its buttons.
    textarea.current?.blur();
  };

  const submit = () => {
    const body = toStored(text, picked).trim();
    if (!body) return;
    onSubmit(body);
    if (!onCancel) reset();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (matches.length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => (h + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(matches[highlight]);
        return;
      }
    }
    if (e.key === "Escape") {
      e.stopPropagation();
      if (query !== null) setQuery(null);
      else if (onCancel) onCancel();
      else textarea.current?.blur();
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="relative min-w-0 flex-1">
      <div className={cn("rounded-lg border bg-card transition-shadow", open && "ring-2 ring-ring/40")}>
        <textarea
          ref={textarea}
          autoFocus={Boolean(onCancel)}
          value={text}
          rows={open ? 3 : 1}
          maxLength={LIMITS.comment}
          placeholder="Write a comment… Use @ to mention someone"
          aria-label="Comment"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setDraft({ text: e.target.value, picked });
            updateQuery(e.target.value, e.target.selectionStart);
          }}
          onKeyDown={onKeyDown}
          className="block w-full resize-none bg-transparent px-3 py-2 text-sm outline-none"
        />
        {open ? (
          <div className="flex items-center justify-between gap-2 border-t px-2 py-1.5">
            <span className="hidden text-xs text-muted-foreground sm:inline">⌘ + Enter to send</span>
            <div className="ml-auto flex gap-1">
              <Button size="sm" variant="ghost" onClick={onCancel ?? reset}>
                Cancel
              </Button>
              <Button size="sm" onClick={submit} disabled={!text.trim()}>
                {submitLabel}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {matches.length > 0 ? (
        <ul
          role="listbox"
          aria-label="Mention someone"
          // Opens upwards: the box is often the last thing in view, which would cut the list off.
          className="absolute bottom-full left-0 z-50 mb-1 w-64 overflow-hidden rounded-lg border bg-popover p-1 shadow-lift"
        >
          {matches.map((member, index) => (
            <li
              key={member.id}
              role="option"
              aria-selected={index === highlight}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(member);
              }}
              onMouseEnter={() => setHighlight(index)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                index === highlight && "bg-accent text-accent-foreground",
              )}
            >
              <UserAvatar user={member} size="sm" />
              <span className="truncate">{member.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type Draft = { text: string; picked: Record<string, string> };

/** Turns a stored body back into editable text plus the names that were mentioned. */
function fromStored(body: string): Draft {
  const picked: Record<string, string> = {};
  const text = splitMentions(body)
    .map((part) => {
      if (part.kind === "text") return part.text;
      picked[part.name] = part.userId;
      return `@${part.name}`;
    })
    .join("");
  return { text, picked };
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replaces "@Name" with mention tokens for every name picked from the list. Longest names first. */
function toStored(text: string, picked: Record<string, string>): string {
  let body = text;
  for (const name of Object.keys(picked).sort((a, b) => b.length - a.length)) {
    body = body.replace(new RegExp(`(^|\\s)@${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "gu"), (_, lead: string) => {
      return lead + mentionToken(name, picked[name]);
    });
  }
  return body;
}

/** A comment body with mentions highlighted. */
function CommentBody({ body, meId }: { body: string; meId: string | undefined }) {
  return (
    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
      {splitMentions(body).map((part, i) =>
        part.kind === "text" ? (
          <span key={i}>{part.text}</span>
        ) : (
          <span
            key={i}
            className={cn(
              "rounded px-0.5 font-medium text-brand",
              part.userId === meId && "bg-brand/12",
            )}
          >
            @{part.name}
          </span>
        ),
      )}
    </p>
  );
}

/** One comment with its reactions and actions. */
export function CommentItem({
  comment,
  api,
  canComment,
}: {
  comment: CommentDto;
  api: CardDetailsApi;
  canComment: boolean;
}) {
  const me = useBoard((s) => s.me);
  const findPerson = useFindPerson();
  const [editing, setEditing] = useState(false);
  const author = findPerson(comment.authorId);
  const isMine = Boolean(me && comment.authorId === me.id);
  const canDelete = isMine || me?.role === "admin";

  const change = (details: CardDetails, next: (comment: CommentDto) => Partial<CommentDto>): CardDetails => ({
    ...details,
    comments: details.comments.map((c) => (c.id === comment.id ? { ...c, ...next(c) } : c)),
  });

  const isMyReaction = (emoji: string) =>
    Boolean(me && comment.reactions.find((r) => r.emoji === emoji)?.userIds.includes(me.id));

  const toggle = (emoji: string) => {
    if (!me) return;
    const on = !isMyReaction(emoji);
    void api.run(toggleReaction, { commentId: comment.id, emoji, on }, (d) =>
      change(d, ({ reactions }) => {
        const others = reactions.filter((r) => r.emoji !== emoji);
        const people = (reactions.find((r) => r.emoji === emoji)?.userIds ?? []).filter((id) => id !== me.id);
        const userIds = on ? [...people, me.id] : people;
        return { reactions: userIds.length > 0 ? [...others, { emoji, userIds }] : others };
      }),
    );
  };

  const saveEdit = (body: string) => {
    setEditing(false);
    const editedAt = new Date().toISOString();
    void api.run(editComment, { commentId: comment.id, body }, (d) => change(d, () => ({ body, editedAt })));
  };

  if (editing) {
    return <CommentBox initial={comment.body} submitLabel="Save" onSubmit={saveEdit} onCancel={() => setEditing(false)} />;
  }

  return (
    <article className="group/comment flex gap-3">
      <UserAvatar user={author} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <header className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold">{author.name}</span>
          <RelativeTime date={comment.createdAt} className="text-xs text-muted-foreground" />
          {comment.editedAt ? <span className="text-xs text-muted-foreground">(edited)</span> : null}
          {canDelete ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Comment actions"
                  className="ml-auto opacity-0 group-hover/comment:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                >
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {isMine ? <DropdownMenuItem onSelect={() => setEditing(true)}>Edit</DropdownMenuItem> : null}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() =>
                    api.run(deleteComment, { commentId: comment.id }, (d) => ({
                      ...d,
                      comments: d.comments.filter((c) => c.id !== comment.id),
                    }))
                  }
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </header>
        <div className="mt-1 rounded-lg rounded-tl-sm bg-muted/60 px-3 py-2">
          <CommentBody body={comment.body} meId={me?.id} />
        </div>

        {comment.reactions.length > 0 || canComment ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {comment.reactions.map((reaction) => {
              const mine = isMyReaction(reaction.emoji);
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  disabled={!canComment}
                  onClick={() => toggle(reaction.emoji)}
                  title={reaction.userIds.map((id) => findPerson(id).name).join(", ")}
                  aria-pressed={mine}
                  aria-label={`${reaction.emoji} ${reaction.userIds.length}`}
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs tabular-nums transition-colors",
                    mine ? "border-brand/40 bg-brand/10 text-foreground" : "bg-card hover:bg-muted",
                  )}
                >
                  <span>{reaction.emoji}</span>
                  {reaction.userIds.length}
                </button>
              );
            })}
            {canComment ? (
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Add a reaction"
                    className="rounded-full text-muted-foreground opacity-0 group-hover/comment:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                  >
                    <SmilePlusIcon />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="flex w-auto gap-0.5 p-1">
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => toggle(emoji)}
                      className={cn("size-8 rounded-md text-base hover:bg-muted", isMyReaction(emoji) && "bg-brand/12")}
                      aria-label={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
