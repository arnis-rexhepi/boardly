"use client";

import { shallow, useOther, useOthersConnectionIds } from "@liveblocks/react";
import { memo, useCallback } from "react";
import { usePresence } from "./realtime";

/**
 * Shares this person's pointer position with everyone else on the board.
 * Positions are relative to the scrolling content (not the window), so a cursor
 * points at the same card for everyone, whatever their screen size or scroll.
 */
export function useCursorTracking(contentRef: React.RefObject<HTMLElement | null>) {
  const { enabled, setPresence } = usePresence();

  const onPointerMove = useCallback(
    (event: React.PointerEvent) => {
      const content = contentRef.current;
      if (!enabled || !content || event.pointerType === "touch") return;
      const rect = content.getBoundingClientRect();
      setPresence({ cursor: { x: Math.round(event.clientX - rect.left), y: Math.round(event.clientY - rect.top) } });
    },
    [contentRef, enabled, setPresence],
  );

  const onPointerLeave = useCallback(() => {
    if (enabled) setPresence({ cursor: null });
  }, [enabled, setPresence]);

  return { onPointerMove, onPointerLeave };
}

/** Everyone else's cursors. Renders nothing when real-time is off. */
export function LiveCursors() {
  const { enabled } = usePresence();
  return enabled ? <Cursors /> : null;
}

function Cursors() {
  const ids = useOthersConnectionIds();
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {ids.map((id) => (
        <Cursor key={id} connectionId={id} />
      ))}
    </div>
  );
}

/** One person's cursor. Each re-renders on its own, so one moving cursor doesn't redraw the rest. */
const Cursor = memo(function Cursor({ connectionId }: { connectionId: number }) {
  const cursor = useOther(connectionId, (o) => o.presence.cursor, shallow);
  const info = useOther(connectionId, (o) => o.info, shallow);
  if (!cursor) return null;

  return (
    <div
      className="absolute top-0 left-0 transition-transform duration-100 ease-linear motion-reduce:transition-none"
      style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
    >
      <svg width="16" height="18" viewBox="0 0 16 18" fill="none" className="drop-shadow-sm">
        <path d="M1 1L15 8.2L8.4 9.6L5.4 16.4L1 1Z" fill={info.color} stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span
        className="absolute top-4 left-3 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm"
        style={{ backgroundColor: info.color }}
      >
        {info.name.split(" ")[0]}
      </span>
    </div>
  );
});
