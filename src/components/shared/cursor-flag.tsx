/** Someone's pointer with their name on it. Place it in a positioned parent. */
export function CursorFlag({ name, color, textColor = "white" }: { name: string; color: string; textColor?: string }) {
  return (
    <>
      <svg aria-hidden width="16" height="18" viewBox="0 0 16 18" className="drop-shadow-sm">
        <path d="M1 1L15 8.2L8.4 9.6L5.4 16.4L1 1Z" fill={color} stroke={textColor} strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span
        className="absolute top-4 left-3 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow-sm"
        style={{ backgroundColor: color, color: textColor }}
      >
        {name}
      </span>
    </>
  );
}
