import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Create your account" };

/** Clerk's sign-up form. Invited people land here from their invitation email. */
export default function SignUpPage() {
  return <SignUp />;
}
