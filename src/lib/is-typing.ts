/** True while someone is typing in this element, so shortcuts don't fire and ⌘Z stays with the text. */
export function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
}
