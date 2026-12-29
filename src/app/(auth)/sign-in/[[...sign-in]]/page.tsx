import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in" };

/** Clerk's sign-in form, styled with the app's colors. */
export default function SignInPage() {
  return <SignIn appearance={{ elements: { cardBox: "shadow-none border", rootBox: "w-full max-w-[400px]" } }} />;
}
