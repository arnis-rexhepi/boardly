export const ROLES = ["admin", "member", "guest"] as const;
export type Role = (typeof ROLES)[number];

/** Everything a person can try to do. Checked on the server for every request. */
export type Action =
  | "board:view"
  | "board:edit"
  | "board:create"
  | "board:delete"
  | "board:share"
  | "comment:create"
  | "workspace:invite"
  | "workspace:manage";

const allowed: Record<Role, ReadonlySet<Action>> = {
  admin: new Set<Action>([
    "board:view",
    "board:edit",
    "board:create",
    "board:delete",
    "board:share",
    "comment:create",
    "workspace:invite",
    "workspace:manage",
  ]),
  member: new Set<Action>(["board:view", "board:edit", "board:create", "board:share", "comment:create"]),
  // Guests are view-only: they can look but not change anything.
  guest: new Set<Action>(["board:view"]),
};

/** Returns true when the role may perform the action. */
export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  return allowed[role].has(action);
}

/**
 * Decides someone's role in a workspace. Clerk only knows "admin" and "member",
 * so a guest role lives in our database: it is kept unless Clerk says admin.
 */
export function resolveRole(clerkRole: string, existing: Role | undefined, invited: Role | undefined): Role {
  if (clerkRole === "org:admin") return "admin";
  if (existing && existing !== "admin") return existing;
  if (invited && invited !== "admin") return invited;
  return "member";
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  member: "Member",
  guest: "Guest",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "Manages members, roles and every board",
  member: "Creates and edits boards, lists and cards",
  guest: "Can view boards but not change them",
};
