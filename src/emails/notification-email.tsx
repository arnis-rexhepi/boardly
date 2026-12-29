import { Body, Button, Container, Head, Hr, Html, Preview, Section, Text } from "react-email";

export type NotificationEmailProps = {
  heading: string;
  body?: string;
  boardTitle: string;
  cardTitle: string;
  url: string;
  settingsUrl: string;
};

const colors = {
  ink: "#1c1b19",
  muted: "#6f6b64",
  line: "#e7e5e0",
  paper: "#f7f6f3",
  accent: "#0f6e5f",
};

/** The one email layout every notification uses: what happened, on which card, and a button to open it. */
export function NotificationEmail({ heading, body, boardTitle, cardTitle, url, settingsUrl }: NotificationEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{heading}</Preview>
      <Body style={{ backgroundColor: colors.paper, fontFamily: "-apple-system, Segoe UI, Helvetica, Arial, sans-serif", margin: 0, padding: "32px 0" }}>
        <Container style={{ backgroundColor: "#ffffff", border: `1px solid ${colors.line}`, borderRadius: 12, maxWidth: 520, padding: 32 }}>
          <Text style={{ color: colors.accent, fontSize: 13, fontWeight: 600, letterSpacing: 0.2, margin: "0 0 24px" }}>
            Boardly
          </Text>
          <Text style={{ color: colors.ink, fontSize: 18, fontWeight: 600, lineHeight: "26px", margin: "0 0 8px" }}>
            {heading}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 14, margin: "0 0 20px" }}>
            {boardTitle} · {cardTitle}
          </Text>
          {body ? (
            <Section style={{ borderLeft: `3px solid ${colors.line}`, padding: "2px 0 2px 14px", margin: "0 0 24px" }}>
              <Text style={{ color: colors.ink, fontSize: 14, lineHeight: "22px", margin: 0, whiteSpace: "pre-wrap" }}>{body}</Text>
            </Section>
          ) : null}
          <Button
            href={url}
            style={{ backgroundColor: colors.ink, borderRadius: 8, color: "#ffffff", fontSize: 14, fontWeight: 600, padding: "10px 16px" }}
          >
            Open card
          </Button>
          <Hr style={{ borderColor: colors.line, margin: "32px 0 16px" }} />
          <Text style={{ color: colors.muted, fontSize: 12, margin: 0 }}>
            You get this email because you use Boardly. Manage what you receive in your{" "}
            <a href={settingsUrl} style={{ color: colors.muted }}>
              notification inbox
            </a>
            .
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

NotificationEmail.PreviewProps = {
  heading: "Maya mentioned you",
  body: "@Sam can you take a look at the export before Friday?",
  boardTitle: "Q3 Sprint",
  cardTitle: "Export reports as CSV",
  url: "http://localhost:3000",
  settingsUrl: "http://localhost:3000",
} satisfies NotificationEmailProps;

export default NotificationEmail;
