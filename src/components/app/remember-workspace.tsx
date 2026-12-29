"use client";

import { useEffect } from "react";
import { LAST_WORKSPACE_COOKIE } from "@/lib/cookies";

/** Stores the current workspace in a cookie so /app opens it next time. */
export function RememberWorkspace({ slug }: { slug: string }) {
  useEffect(() => {
    document.cookie = `${LAST_WORKSPACE_COOKIE}=${encodeURIComponent(slug)}; path=/; max-age=31536000; samesite=lax`;
  }, [slug]);
  return null;
}
