"use client";

import { format, formatDistanceStrict } from "date-fns";
import { useEffect, useState } from "react";

/** "3m ago" style time that refreshes itself every minute, with the exact time on hover. */
export function RelativeTime({ date, className }: { date: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const value = new Date(date);
  const seconds = (now - value.getTime()) / 1000;
  return (
    <time dateTime={date} title={format(value, "PPpp")} className={className} suppressHydrationWarning>
      {seconds < 45 ? "just now" : `${formatDistanceStrict(value, now)} ago`}
    </time>
  );
}
