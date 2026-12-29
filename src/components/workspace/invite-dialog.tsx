"use client";

import { Loader2Icon, UserPlusIcon } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from "@/lib/permissions";
import { inviteMembers } from "@/server/actions/members";

/** Splits pasted text into email addresses (commas, spaces or new lines). */
function splitEmails(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

/** Invite people by email with a role. Clerk sends the invitation emails. */
export function InviteDialog({ workspaceId }: { workspaceId: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const emails = splitEmails(text);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await inviteMembers({ workspaceId, emails, role });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const { invited, skipped } = result.data;
      if (invited.length > 0) toast.success(`Invited ${invited.length} ${invited.length === 1 ? "person" : "people"}`);
      for (const s of skipped) toast.warning(`${s.email}: ${s.reason}`);
      if (skipped.length === 0) {
        setText("");
        setOpen(false);
      } else {
        setText(skipped.map((s) => s.email).join("\n"));
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon /> Invite people
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Invite to workspace</DialogTitle>
            <DialogDescription>They’ll get an email with a link to join.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="invite-emails">Email addresses</Label>
            <Textarea
              id="invite-emails"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              placeholder={"maya@company.com\nsam@company.com"}
              rows={4}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">Separate addresses with commas or new lines.</p>
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={role} onValueChange={(value) => setRole(value as Role)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["member", "guest", "admin"] as const).map((r) => (
                  <SelectItem key={r} value={r}>
                    <span className="font-medium">{ROLE_LABELS[r]}</span>
                    <span className="text-muted-foreground"> — {ROLE_DESCRIPTIONS[r]}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || emails.length === 0}>
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Send {emails.length > 1 ? `${emails.length} invites` : "invite"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
