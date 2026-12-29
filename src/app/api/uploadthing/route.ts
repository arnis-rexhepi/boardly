import { createRouteHandler } from "uploadthing/next";
import { keepRequestContext } from "@/server/request-context";
import { uploadRouter } from "@/server/uploadthing";

const handler = createRouteHandler({ router: uploadRouter });

/** UploadThing's upload endpoints (presigned URLs and upload callbacks). */
export const GET = keepRequestContext(handler.GET);
export const POST = keepRequestContext(handler.POST);
