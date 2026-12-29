"use client";

import { DownloadIcon, FileIcon, FileTextIcon, ImageIcon, MoreHorizontalIcon, PaperclipIcon, Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/shared/relative-time";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AttachmentDto } from "@/lib/types";
import { useUploadThing } from "@/lib/uploadthing";
import { deleteAttachment } from "@/server/actions/attachments";
import { useBoardContext } from "../board-provider";
import type { CardDetailsApi } from "./use-card-details";

/** Human-friendly file size, like "2.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

function iconFor(contentType: string) {
  if (contentType.startsWith("image/")) return ImageIcon;
  if (contentType === "application/pdf" || contentType.startsWith("text/")) return FileTextIcon;
  return FileIcon;
}

/** The "Attach" button. Uploads go straight to storage after the server checks permission. */
export function useAttachmentUpload(cardId: string, api: CardDetailsApi) {
  const { startUpload, isUploading } = useUploadThing("cardAttachment", {
    onClientUploadComplete: () => {
      void api.reload();
    },
    onUploadError: (error) => {
      toast.error(error.message || "The upload failed. Try again.");
    },
  });
  const upload = (files: File[]) => {
    if (files.length === 0) return;
    void startUpload(files, { cardId });
  };
  return { upload, isUploading };
}

/** Hidden file picker plus a button that opens it. */
export function AttachButton({
  onFiles,
  busy,
  disabled,
  children,
  className,
}: {
  onFiles: (files: File[]) => void;
  busy: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <Button
        variant="secondary"
        size="sm"
        className={className}
        disabled={busy || disabled}
        onClick={() => input.current?.click()}
      >
        <PaperclipIcon /> {busy ? "Uploading…" : children}
      </Button>
    </>
  );
}

/** Files attached to a card, newest first. */
export function Attachments({
  cardId,
  attachments,
  coverImageUrl,
  api,
  editable,
}: {
  cardId: string;
  attachments: AttachmentDto[];
  coverImageUrl: string | null;
  api: CardDetailsApi;
  editable: boolean;
}) {
  const { dispatch } = useBoardContext();
  if (attachments.length === 0) return null;

  return (
    <ul className="space-y-2">
      {attachments.map((file) => {
        const isImage = file.contentType.startsWith("image/");
        const isCover = coverImageUrl === file.url;
        const Icon = iconFor(file.contentType);
        return (
          <li key={file.id} className="group/file flex items-center gap-3 rounded-lg p-1 hover:bg-muted/60">
            <a
              href={file.url}
              target="_blank"
              rel="noreferrer"
              className="relative flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted"
            >
              {isImage ? (
                <Image src={file.url} alt="" fill sizes="80px" className="object-cover" />
              ) : (
                <Icon className="size-5 text-muted-foreground" />
              )}
            </a>
            <div className="min-w-0 flex-1">
              <a href={file.url} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium hover:underline">
                {file.name}
              </a>
              <p className="text-xs text-muted-foreground">
                {formatBytes(file.size)} · <RelativeTime date={file.createdAt} />
                {isCover ? " · Cover" : ""}
              </p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${file.name}`}>
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem asChild>
                  <a href={file.url} target="_blank" rel="noreferrer" download={file.name}>
                    <DownloadIcon /> Download
                  </a>
                </DropdownMenuItem>
                {editable && isImage ? (
                  <DropdownMenuItem
                    onSelect={() =>
                      dispatch({
                        type: "updateCard",
                        input: { cardId, coverAttachmentId: isCover ? null : file.id },
                      })
                    }
                  >
                    <ImageIcon /> {isCover ? "Remove cover" : "Make cover"}
                  </DropdownMenuItem>
                ) : null}
                {editable ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() =>
                        api.run(deleteAttachment, { attachmentId: file.id }, (d) => ({
                          ...d,
                          attachments: d.attachments.filter((a) => a.id !== file.id),
                        }))
                      }
                    >
                      <Trash2Icon /> Delete
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        );
      })}
    </ul>
  );
}
