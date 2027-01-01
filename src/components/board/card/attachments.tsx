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
function formatBytes(bytes: number): string {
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

/** Picks files and uploads them straight to storage, after the server checked permission. */
export function UploadButton({ cardId, api, label }: { cardId: string; api: CardDetailsApi; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { startUpload, isUploading } = useUploadThing("cardAttachment", {
    onClientUploadComplete: () => void api.reload(),
    onUploadError: (error) => void toast.error(error.message || "The upload failed. Try again."),
  });

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Cleared, so the same file can be picked again.
          e.target.value = "";
          if (files.length > 0) void startUpload(files, { cardId });
        }}
      />
      <Button variant="secondary" size="sm" disabled={isUploading} onClick={() => input.current?.click()}>
        <PaperclipIcon /> {isUploading ? "Uploading…" : label}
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
