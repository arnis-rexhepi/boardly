"use client";

import { ArchiveIcon, ArchiveRestoreIcon, LinkIcon, MoreHorizontalIcon, XIcon } from "lucide-react";
import Image from "next/image";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { EditableText } from "@/components/shared/editable-text";
import { AvatarStack } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LIMITS } from "@/lib/constants";
import { firstName } from "@/lib/names";
import type { CardDetails, CardSummary } from "@/lib/types";
import { syncCardDescription } from "@/server/actions/cards";
import { ActivityItem } from "../activity-item";
import { useBoard, useBoardContext, useCan } from "../board-provider";
import { upsertCard } from "../board-state";
import { useBoardUi } from "../board-ui";
import { ListSelect } from "../list-select";
import { usePresence } from "../realtime";
import { Attachments, UploadButton } from "./attachments";
import { CardFacts } from "./card-facts";
import { Checklists } from "./checklists";
import { CommentComposer, CommentItem } from "./comments";
import { Description } from "./description-editor";
import { useCardDetails, type CardDetailsApi } from "./use-card-details";

/**
 * The open card, in a panel beside the board. It isn't modal: the board stays visible and usable,
 * so you can follow changes or open another card. On phones it covers the whole screen.
 */
export function CardPanel() {
  const { openCardId, closeCard } = useBoardUi();
  return (
    <Dialog modal={false} open={openCardId !== null} onOpenChange={(open) => !open && closeCard()}>
      {openCardId ? (
        <DialogPrimitive.Content
          className="flex flex-col overflow-y-auto bg-card text-sm text-card-foreground outline-none duration-200 animate-in fade-in-0 slide-in-from-right-6 max-md:fixed max-md:inset-0 max-md:z-50 md:my-2.5 md:mr-2.5 md:w-[26rem] md:shrink-0 md:rounded-2xl md:shadow-lift lg:w-[29rem]"
          // Focus stays where it was instead of jumping to the first button.
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={keepOpenWhileTyping}
        >
          <CardDetailsView key={openCardId} cardId={openCardId} />
        </DialogPrimitive.Content>
      ) : null}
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
      <>
        <PanelBar />
        <div className="px-6 py-14 text-center">
          <DialogTitle className="text-lg font-bold">This card isn&apos;t available</DialogTitle>
          <DialogDescription className="mx-auto mt-1.5 max-w-sm">
            {api.state.error.replace(/\.$/, "")}. It may have been deleted, or you may no longer have access.
          </DialogDescription>
        </div>
      </>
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
  const { viewersByCard, editorsByCard } = usePresence();
  const viewers = viewersByCard.get(card.id) ?? [];
  const editor = editorsByCard.get(card.id)?.[0];
  const listTitle = useBoard((s) => s.lists[card.listId]?.title);

  return (
    <>
      <PanelBar>
        {editable ? (
          <ListSelect
            value={card.listId}
            onChange={(toListId) => dispatch({ type: "moveCard", input: { cardId: card.id, toListId, afterCardId: null } })}
            size="sm"
            className="min-w-0 border-none bg-secondary font-medium shadow-none"
            aria-label="Move to list"
          />
        ) : (
          <span className="truncate px-1 font-medium">{listTitle ?? "An archived list"}</span>
        )}
        {viewers.length > 0 ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <AvatarStack users={viewers} max={3} />
            <span className="truncate">{editor ? `${firstName(editor.name)} is editing` : "also viewing"}</span>
          </span>
        ) : null}
        {!isPublic ? <CardMenu cardId={card.id} canArchive={editable} /> : null}
      </PanelBar>

      {archived ? (
        <div className="mx-5 mb-4 flex items-center gap-3 rounded-lg bg-warning/15 px-3 py-2">
          <ArchiveIcon className="size-4 shrink-0" />
          <span className="flex-1">This card is archived.</span>
          {canEditBoard ? (
            <Button size="sm" variant="outline" onClick={() => dispatch({ type: "restoreCard", input: { cardId: card.id } })}>
              <ArchiveRestoreIcon /> Restore
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-7 px-5 pb-16">
        <div className="space-y-4">
          {card.coverImageUrl ? (
            <div className="relative h-40 overflow-hidden rounded-xl bg-muted">
              <Image src={card.coverImageUrl} alt="" fill sizes="464px" className="object-cover" />
            </div>
          ) : card.coverColor ? (
            <div data-color={card.coverColor} className="swatch h-14 rounded-xl" />
          ) : null}

          <DialogTitle className="text-2xl leading-tight font-bold">
            <EditableText
              value={card.title}
              label="Card title"
              editable={editable}
              multiline
              maxLength={LIMITS.cardTitle}
              onSave={(title) => dispatch({ type: "updateCard", input: { cardId: card.id, title } })}
            />
          </DialogTitle>

          <CardFacts card={card} api={api} editable={editable} />
        </div>

        <Section title="Description">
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
          <TabsList>
            <TabsTrigger value="comments">Comments{details.comments.length ? ` · ${details.comments.length}` : ""}</TabsTrigger>
            <TabsTrigger value="activity">History</TabsTrigger>
          </TabsList>
          <TabsContent value="comments" className="mt-4 space-y-5">
            {canComment && !archived ? <CommentComposer cardId={card.id} api={api} /> : null}
            {isPublic && details.comments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No comments yet.</p>
            ) : null}
            {details.comments.map((comment) => (
              <CommentItem key={comment.id} comment={comment} api={api} canComment={canComment && !archived} />
            ))}
          </TabsContent>
          <TabsContent value="activity" className="mt-4">
            {details.activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing has happened here yet.</p>
            ) : (
              <ol className="space-y-3">
                {details.activity.map((entry) => (
                  <ActivityItem key={entry.id} entry={entry} inCard />
                ))}
              </ol>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

/** The panel's top row, which stays in view while the card scrolls. */
function PanelBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 bg-card px-4">
      {children}
      <DialogClose asChild>
        <Button variant="ghost" size="icon" className="ml-auto" aria-label="Close card">
          <XIcon />
        </Button>
      </DialogClose>
    </div>
  );
}

function CardMenu({ cardId, canArchive }: { cardId: string; canArchive: boolean }) {
  const { dispatch } = useBoardContext();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Card menu">
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          onSelect={() => {
            void navigator.clipboard.writeText(window.location.href);
            toast.success("Link copied");
          }}
        >
          <LinkIcon /> Copy link
        </DropdownMenuItem>
        {canArchive ? (
          <DropdownMenuItem onSelect={() => dispatch({ type: "archiveCard", input: { cardId } })}>
            <ArchiveIcon /> Archive
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2.5">
      <div className="flex min-h-7 items-center gap-3">
        <h3 className="flex-1 text-base font-bold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function DetailsSkeleton() {
  return (
    <>
      <PanelBar />
      <div className="space-y-7 px-5" aria-busy="true" aria-label="Loading card">
        <DialogTitle className="sr-only">Loading card</DialogTitle>
        <Skeleton className="h-7 w-2/3" />
        <div className="space-y-2.5">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    </>
  );
}
