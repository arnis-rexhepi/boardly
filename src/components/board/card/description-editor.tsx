"use client";

import { useIsEditorReady, useLiveblocksExtension } from "@liveblocks/react-tiptap";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type ChainedCommands, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  BoldIcon,
  CodeIcon,
  Heading2Icon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  StrikethroughIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { descriptionField } from "@/lib/rooms";
import { cn } from "@/lib/utils";
import { usePresence } from "../realtime";

type DescriptionProps = {
  cardId: string;
  editable: boolean;
  /** Saved plain text, shown while (or whenever) the shared document isn't available. */
  fallbackText: string;
  /** Called once the person has typed something, so the card knows to save the search text on close. */
  onChange: () => void;
};

/**
 * The card description. Everyone with the card open edits the same document at
 * the same time (Yjs through Liveblocks), and sees each other's text cursors.
 */
export function Description(props: DescriptionProps) {
  const { enabled } = usePresence();
  if (enabled) return <CollaborativeDescription {...props} />;
  return props.fallbackText ? <SavedText>{props.fallbackText}</SavedText> : <p className="text-muted-foreground">No description yet.</p>;
}

function SavedText({ children }: { children: string }) {
  return <p className="leading-relaxed whitespace-pre-wrap">{children}</p>;
}

function CollaborativeDescription({ cardId, editable, fallbackText, onChange }: DescriptionProps) {
  const { setPresence } = usePresence();
  const liveblocks = useLiveblocksExtension({ field: descriptionField(cardId), comments: false, mentions: false });
  const ready = useIsEditorReady();
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const editor = useEditor({
    // The server can't know the shared document, so render only in the browser.
    immediatelyRender: false,
    editable,
    extensions: [
      liveblocks,
      // Liveblocks keeps its own undo history that only undoes your own edits.
      StarterKit.configure({ undoRedo: false, heading: { levels: [2, 3] }, link: { openOnClick: true, autolink: true } }),
      // Read when shown, because archiving or restoring the card switches editing while it is open.
      Placeholder.configure({
        showOnlyWhenEditable: false,
        placeholder: ({ editor }) => (editor.isEditable ? "Add more detail, links or notes…" : "No description yet."),
      }),
    ],
    editorProps: {
      attributes: {
        class: "prose-editor min-h-24 px-3 py-2",
        "aria-label": "Card description",
      },
    },
    onUpdate: ({ transaction }) => {
      // Only edits typed here count: not ones arriving from other people, and not
      // the update the editor reports when it only switches to read-only or back.
      if (transaction.docChanged && !transaction.getMeta("y-sync$")) {
        onChange();
        setPresence({ editingCardId: cardId });
        clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setPresence({ editingCardId: null }), 2500);
      }
    },
    onBlur: () => {
      clearTimeout(typingTimer.current);
      setPresence({ editingCardId: null });
    },
  });

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  // Until the shared document has loaded, the editor would look empty even if there is a description.
  if (!editor || !ready) return fallbackText ? <SavedText>{fallbackText}</SavedText> : <Skeleton className="h-24 w-full" />;

  return (
    <div
      className={cn(
        editable
          ? "rounded-lg border transition-colors focus-within:ring-2 focus-within:ring-ring/40 hover:border-foreground/15"
          : "[&_.prose-editor]:min-h-0 [&_.prose-editor]:p-0",
      )}
    >
      {editable ? <Toolbar editor={editor} /> : null}
      <EditorContent editor={editor} />
    </div>
  );
}

const FORMATS: { label: string; icon: LucideIcon; name: string; toggle: (chain: ChainedCommands) => ChainedCommands }[] = [
  { label: "Bold", icon: BoldIcon, name: "bold", toggle: (chain) => chain.toggleBold() },
  { label: "Italic", icon: ItalicIcon, name: "italic", toggle: (chain) => chain.toggleItalic() },
  { label: "Strikethrough", icon: StrikethroughIcon, name: "strike", toggle: (chain) => chain.toggleStrike() },
  { label: "Inline code", icon: CodeIcon, name: "code", toggle: (chain) => chain.toggleCode() },
  { label: "Heading", icon: Heading2Icon, name: "heading", toggle: (chain) => chain.toggleHeading({ level: 2 }) },
  { label: "Bulleted list", icon: ListIcon, name: "bulletList", toggle: (chain) => chain.toggleBulletList() },
  { label: "Numbered list", icon: ListOrderedIcon, name: "orderedList", toggle: (chain) => chain.toggleOrderedList() },
  { label: "Quote", icon: QuoteIcon, name: "blockquote", toggle: (chain) => chain.toggleBlockquote() },
];

function Toolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => FORMATS.filter((format) => editor.isActive(format.name)).map((format) => format.name),
  });

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b px-1.5 py-1">
      {FORMATS.map(({ label, icon: Icon, name, toggle }) => (
        <Toggle
          key={name}
          size="sm"
          pressed={active.includes(name)}
          onPressedChange={() => toggle(editor.chain().focus()).run()}
          aria-label={label}
          title={label}
          className="size-7 min-w-7 p-0"
        >
          <Icon className="size-3.5" />
        </Toggle>
      ))}
    </div>
  );
}
