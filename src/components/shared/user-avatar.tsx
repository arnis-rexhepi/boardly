import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { colorForUser } from "@/lib/colors";
import { initials } from "@/lib/names";
import { cn } from "@/lib/utils";

type Person = { id: string; name: string; imageUrl?: string | null };

/** A person's photo, or their initials on their personal color. */
export function UserAvatar({
  user,
  size = "default",
  className,
}: {
  user: Person;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  return (
    <Avatar size={size} className={className}>
      {user.imageUrl ? <AvatarImage src={user.imageUrl} alt="" /> : null}
      <AvatarFallback
        className="text-[0.7em] font-semibold text-white"
        style={{ backgroundColor: colorForUser(user.id) }}
      >
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Overlapping avatars with a "+N" when there are more than `max`. */
export function AvatarStack({
  users,
  max = 4,
  size = "sm",
  className,
}: {
  users: Person[];
  max?: number;
  size?: "sm" | "default";
  className?: string;
}) {
  const shown = users.slice(0, max);
  const extra = users.length - shown.length;
  return (
    <div title={users.map((user) => user.name).join(", ")} className={cn("flex items-center -space-x-1.5", className)}>
      {shown.map((user) => (
        <UserAvatar key={user.id} user={user} size={size} className="ring-2 ring-card" />
      ))}
      {extra > 0 ? (
        <span
          className={cn(
            "relative flex items-center justify-center rounded-full bg-muted font-medium text-muted-foreground ring-2 ring-card",
            size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs",
          )}
        >
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
