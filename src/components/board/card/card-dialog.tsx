"use client";

import { format } from "date-fns";
import {
  AlignLeftIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  CalendarIcon,
  CheckSquareIcon,
  LinkIcon,
  MessageSquareIcon,
  PaintbrushIcon,
  PaperclipIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/shared/relative-time";
import { AvatarStack, UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { describeActivity } from "@/lib/activity-format";
import { LIMITS } from "@/lib/constants";
import { dueStatus } from "@/lib/filters";
import { createId } from "@/lib/ids";
import type { CardDetails, CardSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { syncCardDescription } from "@/server/actions/cards";
import { createChecklist } from "@/server/actions/checklists";
import { shallowEqual, useBoard, useBoardContext, useCan } from "../board-provider";
import { orderedLists, upsertCard } from "../board-state";
import { useBoardUi } from "../board-ui";
import { usePresence } from "../realtime";
import { AttachButton, Attachments, useAttachmentUpload } from "./attachments";
import { Checklists, InlineText } from "./checklists";
import { CommentComposer, CommentItem } from "./comments";
import { Description } from "./description-editor";
import { CoverPicker, DuePicker, LabelPicker, MemberPicker } from "./pickers";
import { useCardDetails, type CardDetailsApi } from "./use-card-details";

/** The card details dialog. Opens whenever the URL has ?card=… */
export function CardDialog() {
  const { openCardId, closeCard } = useBoardUi();
  return (
    <Dialog open={openCardId !== null} onOpenChange={(open) => !open && closeCard()}>
      <DialogContent
        className="top-[4vh] max-h-[92vh] translate-y-0 gap-0 overflow-y-auto p-0 sm:max-w-3xl"
        // Focus the dialog itself instead of the first button, so the keyboard user starts at the top.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={keepOpenWhileTyping}
      >
        {openCardId ? <CardDetailsView key={openCardId} cardId={openCardId} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** Escape while typing leaves the field; pressing it again closes the card. */
function keepOpenWhileTyping(event: KeyboardEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.isContentEditable) {
    event.preventDefault();
    target.blur();
  } else if (target.matches("input, textarea")) {
    // These fields already react to Escape themselves (cancel, or close their own form).
    event.preventDefault();
  }
}

function CardDetailsView({ cardId }: { cardId: string }) {
  const api = useCardDetails(cardId);
  const { setPresence } = usePresence();
  const { store } = useBoardContext();
  const canEdit = useCan("board:edit");
  const descriptionChanged = useRef(false);
  // The live tile wins over the loaded details, so changes made here show instantly.
  const liveCard = useBoard((s) => s.cards[cardId] ?? s.archivedCards[cardId]);
  // Unknown when the card was archived before this visit; then the loaded details decide.
  const liveArchived = useBoard((s) => (s.cards[cardId] ? false : s.archivedCards[cardId] ? true : null));

  // Tell others which card we have open, and save the search text of the description on close.
  useEffect(() => {
    setPresence({ openCardId: cardId });
    return () => {
      setPresence({ openCardId: null, editingCardId: null });
      if (descriptionChanged.current) {
        void syncCardDescription({ cardId }).then((result) => {
          if (result.ok && result.data) {
            const summary = result.data;
            store.update((s) => upsertCard(s, summary));
          }
        });
      }
    };
  }, [cardId, setPresence, store]);

  if (api.state.status === "loading") return <DetailsSkeleton />;
  if (api.state.status === "error") {
    return (
      <div className="px-6 py-14 text-center">
        <DialogTitle className="text-base">This card isn&apos;t available</DialogTitle>
        <DialogDescription className="mx-auto mt-1.5 max-w-sm">
          {api.state.error.replace(/\.$/, "")}. It may have been deleted, or you may no longer have access.
        </DialogDescription>
      </div>
    );
  }

  const { details } = api.state;
  const card: CardSummary = liveCard ?? details.card;
  const archived = liveArchived ?? details.card.archived;
  return (
    <CardBody
      card={card}
      details={details}
      api={api}
      archived={archived}
      editable={canEdit && !archived}
      onDescriptionChange={() => {
        descriptionChanged.current = true;
      }}
    />
  );
}

function CardBody({
  card,
  details,
  api,
  archived,
  editable,
  onDescriptionChange,
}: {
  card: CardSummary;
  details: CardDetails;
  api: CardDetailsApi;
  archived: boolean;
  editable: boolean;
  onDescriptionChange: () => void;
}) {
  const { dispatch, uploads, isPublic } = useBoardContext();
  const canComment = useCan("comment:create");
  const canEditBoard = useCan("board:edit");
  const me = useBoard((s) => s.me);
  const members = useBoard((s) => s.members);
  const lists = useBoard(orderedLists, shallowEqual);
  const labels = useBoard((s) => card.labelIds.flatMap((id) => s.labels[id] ?? []), shallowEqual);
  const assignees = members.filter((m) => card.assigneeIds.includes(m.id));
  const { viewersByCard, editorsByCard } = usePresence();
  const viewers = viewersByCard.get(card.id) ?? [];
  const editors = editorsByCard.get(card.id) ?? [];
  const list = lists.find((l) => l.id === card.listId);
  const due = dueStatus(card);
  const nameOf = (id: string | null | undefined) => members.find((m) => m.id === id)?.name ?? "Someone";

  return (
    <>
      {card.coverImageUrl ? (
        <div className="relative h-40 w-full shrink-0 bg-muted sm:h-48">
          <Image src={card.coverImageUrl} alt="" fill sizes="768px" className="object-cover" />
        </div>
      ) : card.coverColor ? (
        <div data-color={card.coverColor} className="swatch h-16 w-full shrink-0" />
      ) : null}

      {archived ? (
        <div className="flex items-center gap-3 border-b bg-warning/15 py-2.5 pr-12 pl-6 text-sm">
          <ArchiveIcon className="size-4 shrink-0" />
          <span className="flex-1">This card is archived.</span>
          {canEditBoard ? (
            <Button size="sm" variant="outline" onClick={() => dispatch({ type: "restoreCard", input: { cardId: card.id } })}>
              <ArchiveRestoreIcon /> Restore
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="px-5 pt-5 pb-2 sm:px-6">
        <DialogTitle asChild>
          <div className="pr-8 text-lg leading-snug font-semibold tracking-tight">
            <InlineText
              value={card.title}
              editable={editable}
              multiline
              maxLength={LIMITS.cardTitle}
              onSave={(title) => dispatch({ type: "updateCard", input: { cardId: card.id, title } })}
            />
          </div>
        </DialogTitle>
        <DialogDescription asChild>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              in
              {editable ? (
                <Select
                  value={card.listId}
                  onValueChange={(toListId) => dispatch({ type: "moveCard", input: { cardId: card.id, toListId, afterCardId: null } })}
                >
                  <SelectTrigger size="sm" className="h-6 gap-1 px-2 text-xs font-medium text-foreground" aria-label="Move to list">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lists.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="font-medium text-foreground">{list?.title ?? "an archived list"}</span>
              )}
            </span>
            <span>
              Created <RelativeTime date={details.card.createdAt} />
              {details.card.createdById ? ` by ${nameOf(details.card.createdById)}` : ""}
            </span>
            {viewers.length > 0 ? (
              <span className="flex items-center gap-1.5">
                <AvatarStack users={viewers.map((v) => ({ id: v.id, name: v.name, imageUrl: v.avatar }))} max={4} />
                {editors.length > 0 ? `${editors[0].name.split(" ")[0]} is editing` : "also viewing"}
              </span>
            ) : null}
          </div>
        </DialogDescription>
      </div>

      <div className="grid gap-6 px-5 pb-6 sm:grid-cols-[minmax(0,1fr)_176px] sm:px-6">
        <div className="min-w-0 space-y-7">
          {labels.length > 0 || assignees.length > 0 || card.dueAt ? (
            <div className="flex flex-wrap gap-x-6 gap-y-4 pt-2">
              {assignees.length > 0 ? (
                <Field label="Members">
                  <div className="flex flex-wrap items-center gap-1">
                    {assignees.map((m) => (
                      <Tooltip key={m.id}>
                        <TooltipTrigger asChild>
                          <span>
                            <UserAvatar user={m} />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>{m.name}</TooltipContent>
                      </Tooltip>
                    ))}
                    {editable ? (
                      <MemberPicker card={card}>
                        <Button variant="secondary" size="icon" className="rounded-full" aria-label="Add members">
                          <UsersIcon />
                        </Button>
                      </MemberPicker>
                    ) : null}
                  </div>
                </Field>
              ) : null}
              {labels.length > 0 ? (
                <Field label="Labels">
                  <div className="flex flex-wrap gap-1">
                    {labels.map((label) => (
                      <span
                        key={label.id}
                        data-color={label.color}
                        className="chip flex h-8 min-w-10 items-center rounded-md px-3 text-sm font-semibold"
                      >
                        {label.name}
                      </span>
                    ))}
                    {editable ? (
                      <LabelPicker card={card}>
                        <Button variant="secondary" size="icon" aria-label="Edit labels">
                          <TagIcon />
                        </Button>
                      </LabelPicker>
                    ) : null}
                  </div>
                </Field>
              ) : null}
              {card.dueAt ? (
                <Field label="Due date">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={card.dueCompleted}
                      disabled={!editable}
                      aria-label="Mark as done"
                      onCheckedChange={(value) =>
                        dispatch({ type: "updateCard", input: { cardId: card.id, dueCompleted: value === true } })
                      }
                    />
                    {editable ? (
                      <DuePicker card={card}>
                        <Button variant="secondary" size="sm">
                          {format(new Date(card.dueAt), "MMM d, h:mm a")}
                          <DueBadge status={due} />
                        </Button>
                      </DuePicker>
                    ) : (
                      <span className="text-sm">
                        {format(new Date(card.dueAt), "MMM d, h:mm a")} <DueBadge status={due} />
                      </span>
                    )}
                  </div>
                </Field>
              ) : null}
            </div>
          ) : null}

          <Section icon={AlignLeftIcon} title="Description">
            <Description
              cardId={card.id}
              editable={editable}
              fallbackText={details.card.descriptionText}
              onChange={onDescriptionChange}
            />
          </Section>

          {details.checklists.length > 0 ? <Checklists checklists={details.checklists} api={api} editable={editable} /> : null}

          {details.attachments.length > 0 ? (
            <Section
              icon={PaperclipIcon}
              title="Attachments"
              action={editable && uploads ? <UploadButton cardId={card.id} api={api} label="Add" /> : null}
            >
              <Attachments
                cardId={card.id}
                attachments={details.attachments}
                coverImageUrl={card.coverImageUrl}
                api={api}
                editable={editable}
              />
            </Section>
          ) : null}

          <Tabs defaultValue="comments">
            <div className="flex items-center gap-3">
              <MessageSquareIcon className="size-4 text-muted-foreground" />
              <TabsList className="h-8">
                <TabsTrigger value="comments" className="text-xs">
                  Comments{details.comments.length ? ` · ${details.comments.length}` : ""}
                </TabsTrigger>
                <TabsTrigger value="activity" className="text-xs">
                  History
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="comments" className="mt-4 space-y-5">
              {canComment && !archived ? <CommentComposer cardId={card.id} members={members} me={me} api={api} /> : null}
              {isPublic && details.comments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No comments yet.</p>
              ) : null}
              {details.comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  members={members}
                  me={me}
                  api={api}
                  canComment={canComment && !archived}
                />
              ))}
            </TabsContent>
            <TabsContent value="activity" className="mt-4">
              {details.activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing has happened here yet.</p>
              ) : (
                <ol className="space-y-3">
                  {details.activity.map((entry) => {
                    const actor = members.find((m) => m.id === entry.actorId);
                    return (
                      <li key={entry.id} className="flex gap-3 text-sm">
                        <UserAvatar user={actor ?? { id: entry.actorId ?? "gone", name: "Former member" }} size="sm" />
                        <p className="min-w-0 flex-1 leading-snug">
                          <span className="font-semibold">{actor?.name ?? "Someone"}</span>{" "}
                          {describeActivity(entry, nameOf, true)}
                          <RelativeTime date={entry.createdAt} className="block text-xs text-muted-foreground" />
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
            </TabsContent>
          </Tabs>
        </div>

        {editable ? (
          <aside className="space-y-5 sm:pt-2" aria-label="Card actions">
            <SideGroup title="Add to card">
              <MemberPicker card={card}>
                <SideButton icon={UsersIcon}>Members</SideButton>
              </MemberPicker>
              <LabelPicker card={card}>
                <SideButton icon={TagIcon}>Labels</SideButton>
              </LabelPicker>
              <AddChecklist cardId={card.id} api={api} />
              <DuePicker card={card}>
                <SideButton icon={CalendarIcon}>Due date</SideButton>
              </DuePicker>
              {uploads ? (
                <UploadButton cardId={card.id} api={api} label="Attachment" wide />
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <SideButton icon={PaperclipIcon} disabled>
                        Attachment
                      </SideButton>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>File uploads aren&apos;t set up on this server yet.</TooltipContent>
                </Tooltip>
              )}
              <CoverPicker card={card}>
                <SideButton icon={PaintbrushIcon}>Cover</SideButton>
              </CoverPicker>
            </SideGroup>
            <SideGroup title="Actions">
              <SideButton
                icon={LinkIcon}
                onClick={() => {
                  void navigator.clipboard.writeText(window.location.href);
                  toast.success("Link copied");
                }}
              >
                Copy link
              </SideButton>
              <SideButton icon={ArchiveIcon} onClick={() => dispatch({ type: "archiveCard", input: { cardId: card.id } })}>
                Archive
              </SideButton>
            </SideGroup>
          </aside>
        ) : null}
      </div>
    </>
  );
}

function DueBadge({ status }: { status: ReturnType<typeof dueStatus> }) {
  if (status === "overdue") return <span className="rounded bg-destructive px-1.5 py-px text-[11px] font-semibold text-white">Overdue</span>;
  if (status === "soon") return <span className="rounded bg-warning px-1.5 py-px text-[11px] font-semibold text-black/80">Due soon</span>;
  if (status === "done") return <span className="rounded bg-success px-1.5 py-px text-[11px] font-semibold text-white">Done</span>;
  return null;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2.5">
      <div className="flex items-center gap-3">
        <Icon className="size-4 text-muted-foreground" />
        <h3 className="flex-1 text-sm font-semibold">{title}</h3>
        {action}
      </div>
      <div className="sm:pl-7">{children}</div>
    </section>
  );
}

function SideGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-1">{children}</div>
    </div>
  );
}

function SideButton({
  icon: Icon,
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Button variant="secondary" size="sm" className={cn("w-full justify-start", className)} {...props}>
      <Icon className="size-4" />
      {children}
    </Button>
  );
}

function UploadButton({ cardId, api, label, wide = false }: { cardId: string; api: CardDetailsApi; label: string; wide?: boolean }) {
  const { upload, isUploading } = useAttachmentUpload(cardId, api);
  return (
    <AttachButton onFiles={upload} busy={isUploading} className={wide ? "w-full justify-start" : undefined}>
      {label}
    </AttachButton>
  );
}

function AddChecklist({ cardId, api }: { cardId: string; api: CardDetailsApi }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("Checklist");

  if (!adding) {
    return (
      <SideButton icon={CheckSquareIcon} onClick={() => setAdding(true)}>
        Checklist
      </SideButton>
    );
  }

  const submit = () => {
    const value = title.trim();
    setAdding(false);
    setTitle("Checklist");
    if (!value) return;
    const id = createId();
    void api.run(createChecklist, { cardId, id, title: value }, (d) => ({
      ...d,
      checklists: [...d.checklists, { id, title: value, position: "~", items: [] }],
    }));
  };

  return (
    <div className="col-span-2 space-y-1.5 sm:col-span-1">
      <input
        autoFocus
        value={title}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") {
            e.stopPropagation();
            setAdding(false);
          }
        }}
        maxLength={LIMITS.checklistTitle}
        aria-label="Checklist title"
        className="h-8 w-full rounded-md border bg-card px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
      <Button size="sm" className="w-full" onClick={submit}>
        Add checklist
      </Button>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="space-y-6 p-6" aria-busy="true" aria-label="Loading card">
      <DialogTitle className="sr-only">Loading card</DialogTitle>
      <div className="space-y-2">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-3.5 w-48" />
      </div>
      <div className="grid gap-6 sm:grid-cols-[1fr_176px]">
        <div className="space-y-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

