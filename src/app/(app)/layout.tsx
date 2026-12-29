import { auth } from "@clerk/nextjs/server";

/** Every page in this group needs a signed-in user; others are sent to sign in. */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  await auth.protect();
  return <div className="flex min-h-dvh flex-col">{children}</div>;
}
