import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], display: "swap" });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Boardly — boards your team moves together", template: "%s · Boardly" },
  description:
    "A real-time Kanban board. When anyone moves a card, everyone sees it move, with live cursors, presence and collaborative card descriptions.",
  applicationName: "Boardly",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#191816" },
  ],
};

// Clerk draws its own borders so faintly that fields are hard to spot, above all in dark mode.
const clerkField =
  "border border-foreground/35 shadow-none hover:border-foreground/55 focus:border-ring focus:ring-3 focus:ring-ring/30 aria-invalid:border-destructive";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${hanken.variable} ${jetbrains.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full">
        <ClerkProvider
          // The step people see after opening an invite; Clerk's own title is "Fill in missing fields".
          localization={{
            signUp: { continue: { title: "Finish creating your account", subtitle: "Just one more step and you’re in." } },
          }}
          appearance={{
            cssLayerName: "clerk",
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
              borderRadius: "0.5rem",
              fontFamily: "var(--font-hanken)",
            },
            elements: {
              formFieldInput: clerkField,
              otpCodeFieldInput: clerkField,
              socialButtonsBlockButton: "border border-foreground/20 shadow-none hover:border-foreground/35",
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
