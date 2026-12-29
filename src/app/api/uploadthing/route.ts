import { createRouteHandler } from "uploadthing/next";
import { uploadRouter } from "@/server/uploadthing";

/** UploadThing's upload endpoints (presigned URLs and upload callbacks). */
export const { GET, POST } = createRouteHandler({ router: uploadRouter });
