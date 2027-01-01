import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Gabarito, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PINE } from "@/lib/colors";
import { cn } from "@/lib/utils";
import "./globals.css";

const gabarito = Gabarito({ variable: "--font-gabarito", subsets: ["latin"], display: "swap" });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Boardly — boards your team moves together", template: "%s · Boardly" },
  description:
    "A real-time Kanban board. When anyone moves a card, everyone sees it move, with live cursors, presence and collaborative card descriptions.",
  applicationName: "Boardly",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
};

// Every page starts with a pine bar, so the phone's browser bar continues it.
export const viewport: Viewport = { themeColor: PINE };

// Clerk draws its own borders so faintly that fields are hard to spot, above all in dark mode.
const clerkField =
  "border border-foreground/35 shadow-none hover:border-foreground/55 focus:border-ring focus:ring-3 focus:ring-ring/30 aria-invalid:border-destructive";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gabarito.variable} ${jetbrains.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full">
        <ClerkProvider
          // Boardly says "workspace" where Clerk says "organization".
          localization={{
            formFieldLabel__organizationName: "Workspace name",
            formFieldInputPlaceholder__organizationName: "e.g. Acme Studio",
            createOrganization: { title: "New workspace", formButtonSubmit: "Create workspace" },
            organizationList: { createOrganization: "New workspace", action__createOrganization: "New workspace" },
            signIn: {
              start: { title: "Welcome back", subtitle: "Sign in to get to your boards." },
              emailCode: { subtitle: "Enter the code we sent to" },
            },
            signUp: {
              start: { title: "Create your account", subtitle: "Then make your first board." },
              // The step people see after opening an invite; Clerk's own title is "Fill in missing fields".
              continue: { title: "Finish creating your account", subtitle: "Just one more step and you’re in." },
            },
          }}
          appearance={{
            cssLayerName: "clerk",
            // Our pages draw the card around Clerk's forms, so they go without a box of their own.
            options: { elevation: "flush" },
            // Clerk reads our CSS variables, so its screens follow light and dark mode with the app.
            variables: {
              colorPrimary: "var(--primary)",
              colorPrimaryForeground: "var(--primary-foreground)",
              colorBackground: "var(--card)",
              colorForeground: "var(--foreground)",
              colorMuted: "var(--muted)",
              colorMutedForeground: "var(--muted-foreground)",
              colorInput: "var(--card)",
              colorInputForeground: "var(--foreground)",
              colorBorder: "var(--border)",
              colorRing: "var(--ring)",
              colorNeutral: "var(--foreground)",
              colorDanger: "var(--destructive)",
              borderRadius: "0.75rem",
              fontFamily: "var(--font-gabarito)",
            },
            elements: {
              header: "items-start text-left",
              headerTitle: "text-3xl leading-none font-bold tracking-tight",
              headerSubtitle: "text-base",
              formFieldInput: cn(clerkField, "h-11 max-h-none text-base"),
              formButtonPrimary: "h-11 text-base font-bold shadow-none after:hidden",
              otpCodeFieldInput: clerkField,
              socialButtonsBlockButton: "h-11 border border-foreground/20 shadow-none hover:border-foreground/35",
              socialButtonsBlockButtonText: "text-base text-foreground",
            },
          }}
        >
          <ThemeProvider>
            <TooltipProvider delayDuration={300}>
              {children}
              <Toaster position="bottom-right" />
            </TooltipProvider>
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
