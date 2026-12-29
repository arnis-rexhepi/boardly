"use client";

import { MoreHorizontalIcon, SmilePlusIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { RelativeTime } from "@/components/shared/relative-time";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LIMITS, REACTION_EMOJIS } from "@/lib/constants";
import { createId } from "@/lib/ids";
import { mentionToken, splitMentions } from "@/lib/mentions";
import type { CommentDto, Member } from "@/lib/types";
import { cn } from "@/lib/utils";
import { createComment, deleteComment, editComment, toggleReaction } from "@/server/actions/comments";
import type { CardDetailsApi } from "./use-card-details";

type Me = { id: string; role: string } | null;

/**
 * The comment box. Typing "@" opens a member picker; picked names show as
 * "@Name" while typing and are turned into `@[Name](userId)` tokens on send,
 * so the server knows exactly who was mentioned.
 */
export function CommentComposer({
  cardId,
  members,
  me,
  api,
  initial = "",
  onDone,
  commentId,
}: {
  cardId: string;
  members: Member[];
  me: Me;
  api: CardDetailsApi;
  initial?: string;
  onDone?: () => void;
  /** Set when editing an existing comment. */
  commentId?: string;
}) {
  const [{ text, picked }, setDraft] = useState(() => fromStored(initial));
  const [query, setQuery] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);
  const [focused, setFocused] = useState(Boolean(commentId));
  const textarea = useRef<HTMLTextAreaElement>(null);
  const author = members.find((m) => m.id === me?.id);

  const matches = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    return members.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 6);
  }, [members, query]);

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
    const next = before + text.slice(caret);
    setDraft({ text: next, picked: { ...picked, [member.name]: member.id } });
    setQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(before.length, before.length);
    });
  };

  const submit = async () => {
    const body = toStored(text, picked).trim();
    if (!body) return;
    if (commentId) {
      onDone?.();
      await api.run(editComment, { commentId, body }, (d) => ({
        ...d,
        comments: d.comments.map((c) => (c.id === commentId ? { ...c, body, editedAt: new Date().toISOString() } : c)),
      }));
      return;
    }
    const id = createId();
    setDraft({ text: "", picked: {} });
    setFocused(false);
    // Leave the box, so clicking it again opens it with its buttons.
    textarea.current?.blur();
    await api.run(createComment, { cardId, id, body }, (d) => ({
      ...d,
      comments: [
        { id, authorId: me?.id ?? null, body, createdAt: new Date().toISOString(), editedAt: null, reactions: [] },
        ...d.comments,
      ],
    }));
  };

  return (
    <div className="flex gap-3">
      {commentId ? null : <UserAvatar user={author ?? { name: "You", imageUrl: null, id: me?.id ?? "me" }} size="sm" className="mt-1" />}
      <div className="relative min-w-0 flex-1">
        <div className={cn("rounded-lg border bg-card transition-shadow", focused && "ring-2 ring-ring/40")}>
          <textarea
            ref={textarea}
            autoFocus={Boolean(commentId)}
            value={text}
            rows={focused ? 3 : 1}
            maxLength={LIMITS.comment}
            placeholder="Write a comment… Use @ to mention someone"
            aria-label="Comment"
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              setDraft({ text: e.target.value, picked });
              updateQuery(e.target.value, e.target.selectionStart);
            }}
            onKeyDown={(e) => {
              if (query !== null && matches.length > 0) {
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
                else if (commentId) onDone?.();
                else textarea.current?.blur();
              }
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void submit();
              }
            }}
            className="block w-full resize-none bg-transparent px-3 py-2 text-sm outline-none"
          />
          {focused ? (
            <div className="flex items-center justify-between gap-2 border-t px-2 py-1.5">
              <span className="hidden text-xs text-muted-foreground sm:inline">⌘ + Enter to send</span>
              <div className="ml-auto flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (commentId) onDone?.();
                    else {
                      setDraft({ text: "", picked: {} });
                      setFocused(false);
                    }
                  }}
                >
                  Cancel
                </Button>
                <Button size="sm" onClick={() => void submit()} disabled={!text.trim()}>
                  {commentId ? "Save" : "Comment"}
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {query !== null && matches.length > 0 ? (
          <ul
            role="listbox"
            aria-label="Mention someone"
            // Opens upwards: the box is often the last thing in the dialog, which would cut the list off.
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
  members,
  me,
  api,
  canComment,
}: {
  comment: CommentDto;
  members: Member[];
  me: Me;
  api: CardDetailsApi;
  canComment: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const author = members.find((m) => m.id === comment.authorId);
  const isMine = Boolean(me && comment.authorId === me.id);
  const canDelete = isMine || me?.role === "admin";
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Someone";

  const react = (emoji: string, on: boolean) => {
    if (!me) return;
    void api.run(toggleReaction, { commentId: comment.id, emoji, on }, (d) => ({
      ...d,
      comments: d.comments.map((c) => {
        if (c.id !== comment.id) return c;
        const existing = c.reactions.find((r) => r.emoji === emoji);
        const others = c.reactions.filter((r) => r.emoji !== emoji);
        const userIds = on ? [...(existing?.userIds ?? []), me.id] : (existing?.userIds ?? []).filter((id) => id !== me.id);
        return { ...c, reactions: userIds.length ? [...others, { emoji, userIds }] : others };
      }),
    }));
  };

  if (editing) {
    return (
      <CommentComposer
        cardId=""
        commentId={comment.id}
        initial={comment.body}
        members={members}
        me={me}
        api={api}
        onDone={() => setEditing(false)}
      />
    );
  }

  return (
    <article className="group/comment flex gap-3">
      <UserAvatar user={author ?? { id: comment.authorId ?? "gone", name: "Former member", imageUrl: null }} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <header className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold">{author?.name ?? "Former member"}</span>
          <RelativeTime date={comment.createdAt} className="text-xs text-muted-foreground" />
          {comment.editedAt ? <span className="text-xs text-muted-foreground">(edited)</span> : null}
          {isMine || canDelete ? (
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
                {canDelete ? (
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
                ) : null}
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
              const mine = Boolean(me && reaction.userIds.includes(me.id));
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  disabled={!canComment}
                  onClick={() => react(reaction.emoji, !mine)}
                  title={reaction.userIds.map(nameOf).join(", ")}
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
                  {REACTION_EMOJIS.map((emoji) => {
                    const mine = Boolean(me && comment.reactions.find((r) => r.emoji === emoji)?.userIds.includes(me.id));
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => react(emoji, !mine)}
                        className={cn("size-8 rounded-md text-base hover:bg-muted", mine && "bg-brand/12")}
                        aria-label={`React with ${emoji}`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </PopoverContent>
              </Popover>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
