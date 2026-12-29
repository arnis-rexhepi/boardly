import { generateReactHelpers } from "@uploadthing/react";
import type { UploadRouter } from "@/server/uploadthing";

/** Typed upload hooks for our own upload routes. */
export const { useUploadThing } = generateReactHelpers<UploadRouter>();
