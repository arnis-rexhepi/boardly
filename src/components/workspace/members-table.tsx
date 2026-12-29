"use client";

import { MailIcon, MoreHorizontalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/shared/relative-time";
import { UserAvatar } from "@/components/shared/user-avatar";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import type { Member } from "@/lib/types";
import { changeMemberRole, removeMember, revokeInvitation } from "@/server/actions/members";

type PendingInvite = { id: string; email: string; role: Role; createdAt: string };

/** Members with role pickers (for admins), and pending invites that can be cancelled. */
export function MembersTable({
  workspaceId,
  meId,
  canManage,
  members,
  invitations,
}: {
  workspaceId: string;
  meId: string;
  canManage: boolean;
  members: Member[];
  invitations: PendingInvite[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Kept after the dialog closes, so its text doesn't change while it fades out.
  const [removing, setRemoving] = useState<Member | null>(null);
  const leaving = removing?.id === meId;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) =>
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      after?.();
      router.refresh();
    });

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <ul className="divide-y" aria-busy={pending}>
        {members.map((member) => {
          const isMe = member.id === meId;
          return (
            <li key={member.id} className="flex items-center gap-3 px-4 py-3">
              <UserAvatar user={member} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {member.name} {isMe ? <span className="text-muted-foreground">(you)</span> : null}
                </p>
                <p className="truncate text-xs text-muted-foreground">{member.email}</p>
              </div>
              {canManage ? (
                <Select
                  value={member.role}
                  onValueChange={(role) =>
                    run(() => changeMemberRole({ workspaceId, userId: member.id, role }), `${member.name} is now ${role === "admin" ? "an" : "a"} ${ROLE_LABELS[role as Role].toLowerCase()}`)
                  }
                  disabled={pending}
                >
                  <SelectTrigger size="sm" className="w-28" aria-label={`Role of ${member.name}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    {(["admin", "member", "guest"] as const).map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant="secondary">{ROLE_LABELS[member.role]}</Badge>
              )}
              {canManage || isMe ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`More options for ${member.name}`}>
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => {
                        setRemoving(member);
                        setConfirmOpen(true);
                      }}
                    >
                      {isMe ? "Leave workspace" : "Remove from workspace"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </li>
          );
        })}
      </ul>
      {invitations.length > 0 ? (
        <>
          <p className="border-t bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">Pending invites</p>
          <ul className="divide-y border-t">
            {invitations.map((invite) => (
              <li key={invite.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-8 items-center justify-center rounded-full bg-muted">
                  <MailIcon className="size-4 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{invite.email}</p>
                  <p className="text-xs text-muted-foreground">
                    Invited <RelativeTime date={invite.createdAt} /> as {ROLE_LABELS[invite.role].toLowerCase()}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => revokeInvitation({ workspaceId, invitationId: invite.id }), "Invite cancelled")}
                >
                  Cancel invite
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{leaving ? "Leave this workspace?" : `Remove ${removing?.name}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {leaving
                ? "You'll lose access to its boards right away. An admin has to invite you to come back."
                : "They'll lose access to this workspace's boards right away. Their cards and comments stay, and you can invite them again later."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!removing) return;
                run(
                  () => removeMember({ workspaceId, userId: removing.id }),
                  leaving ? "You left the workspace" : `Removed ${removing.name}`,
                  leaving ? () => router.push("/app") : undefined,
                );
              }}
            >
              {leaving ? "Leave workspace" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
