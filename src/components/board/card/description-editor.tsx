"use client";

import { useLiveblocksExtension } from "@liveblocks/react-tiptap";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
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
  /** Saved plain text, shown when real-time editing isn't available. */
  fallbackText: string;
  /** Called once the person has typed something, so the dialog knows to save the search text on close. */
  onChange: () => void;
};

/**
 * The card description. Everyone with the card open edits the same document at
 * the same time (Yjs through Liveblocks), and sees each other's text cursors.
 */
export function Description(props: DescriptionProps) {
  const { enabled } = usePresence();
  if (!enabled) {
    return props.fallbackText ? (
      <p className="text-sm leading-relaxed whitespace-pre-wrap">{props.fallbackText}</p>
    ) : (
      <p className="text-sm text-muted-foreground">No description yet.</p>
    );
  }
  return <CollaborativeDescription {...props} />;
}

function CollaborativeDescription({ cardId, editable, onChange }: DescriptionProps) {
  const { setPresence } = usePresence();
  const liveblocks = useLiveblocksExtension({ field: descriptionField(cardId), comments: false, mentions: false });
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

  if (!editor) return <Skeleton className="h-24 w-full" />;

  return (
    <div
      className={cn(
        "rounded-lg border border-transparent transition-colors",
        editable && "border-border bg-card focus-within:ring-2 focus-within:ring-ring/40 hover:border-foreground/15",
      )}
    >
      {editable ? <Toolbar editor={editor} /> : null}
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      heading: e.isActive("heading", { level: 2 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
    }),
  });

  const buttons = [
    { key: "bold", label: "Bold", icon: BoldIcon, run: () => editor.chain().focus().toggleBold().run() },
    { key: "italic", label: "Italic", icon: ItalicIcon, run: () => editor.chain().focus().toggleItalic().run() },
    { key: "strike", label: "Strikethrough", icon: StrikethroughIcon, run: () => editor.chain().focus().toggleStrike().run() },
    { key: "code", label: "Inline code", icon: CodeIcon, run: () => editor.chain().focus().toggleCode().run() },
    { key: "heading", label: "Heading", icon: Heading2Icon, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { key: "bullet", label: "Bulleted list", icon: ListIcon, run: () => editor.chain().focus().toggleBulletList().run() },
    { key: "ordered", label: "Numbered list", icon: ListOrderedIcon, run: () => editor.chain().focus().toggleOrderedList().run() },
    { key: "quote", label: "Quote", icon: QuoteIcon, run: () => editor.chain().focus().toggleBlockquote().run() },
  ] as const;

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b px-1.5 py-1">
      {buttons.map(({ key, label, icon: Icon, run }) => (
        <Toggle
          key={key}
          size="sm"
          pressed={active[key]}
          onPressedChange={run}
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
