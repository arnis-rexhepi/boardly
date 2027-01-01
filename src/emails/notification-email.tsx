import { Body, Button, Column, Container, Head, Html, Img, Link, Preview, Row, Section, Text } from "react-email";
import { PINE } from "@/lib/colors";

type NotificationEmailProps = {
  heading: string;
  body?: string;
  boardTitle: string;
  cardTitle: string;
  cardUrl: string;
  /** Where Boardly runs, for the logo and the inbox link. */
  appUrl: string;
};

const colors = { ink: "#10211b", muted: "#54665e", page: "#dfeae5", tile: "#f3f7f5", quote: "#bfcfc7" };

/** The one email layout every notification uses: what happened, on which card, and a button to open it. */
export function NotificationEmail({ heading, body, boardTitle, cardTitle, cardUrl, appUrl }: NotificationEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{heading}</Preview>
      <Body style={{ backgroundColor: colors.page, fontFamily: "-apple-system, Segoe UI, Helvetica, Arial, sans-serif", margin: 0, padding: "32px 12px" }}>
        <Container style={{ backgroundColor: "#ffffff", borderRadius: 20, maxWidth: 520, overflow: "hidden" }}>
          <Section style={{ backgroundColor: PINE, padding: "18px 32px" }}>
            <Row>
              <Column style={{ width: 42 }}>
                <Img src={`${appUrl}/apple-icon.png`} alt="" width={32} height={32} style={{ borderRadius: 10 }} />
              </Column>
              <Column style={{ color: "#ffffff", fontSize: 20, fontWeight: 700 }}>Boardly</Column>
            </Row>
          </Section>
          <Section style={{ padding: 32 }}>
            <Text style={{ color: colors.ink, fontSize: 24, fontWeight: 700, lineHeight: "30px", margin: "0 0 20px" }}>{heading}</Text>
            <Section style={{ backgroundColor: colors.tile, borderRadius: 14, padding: "16px 20px" }}>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: "20px", margin: 0 }}>{boardTitle}</Text>
              <Text style={{ color: colors.ink, fontSize: 17, fontWeight: 600, lineHeight: "24px", margin: 0 }}>{cardTitle}</Text>
              {body ? (
                <Text style={{ borderLeft: `3px solid ${colors.quote}`, color: colors.ink, fontSize: 15, lineHeight: "23px", margin: "12px 0 0", paddingLeft: 12, whiteSpace: "pre-wrap" }}>
                  {body}
                </Text>
              ) : null}
            </Section>
            <Button
              href={cardUrl}
              style={{ backgroundColor: PINE, borderRadius: 12, color: "#ffffff", fontSize: 16, fontWeight: 700, marginTop: 24, padding: "13px 22px" }}
            >
              Open card
            </Button>
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: "20px", margin: "28px 0 0" }}>
              You get this email because you use Boardly. See all your notifications in{" "}
              <Link href={`${appUrl}/inbox`} style={{ color: colors.muted, textDecoration: "underline" }}>
                your inbox
              </Link>
              .
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
