import { requireUser } from "@/server/auth";
import { jsonRoute } from "@/server/http";
import { loadNotifications } from "@/server/queries";

/** The signed-in user's latest notifications and how many are unread. */
export async function GET() {
  return jsonRoute(async () => loadNotifications((await requireUser()).id));
}
