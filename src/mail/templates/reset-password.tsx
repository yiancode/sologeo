import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type * as React from "react";

interface ResetPasswordProps {
  name: string;
  url: string;
  siteName: string;
}

export function ResetPasswordTemplate({ name, url, siteName }: ResetPasswordProps) {
  return (
    <Html>
      <Head />
      <Preview>Reset your {siteName} password</Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={h1}>Reset your password</Heading>
          <Text style={text}>
            Hi {name}, we received a request to reset your {siteName} password. Click the button
            below to choose a new one.
          </Text>
          <Section style={{ textAlign: "center", marginBottom: "24px" }}>
            <Button href={url} style={button}>
              Reset Password
            </Button>
          </Section>
          <Text style={smallText}>
            This link expires in 1 hour. If you didn&apos;t request a password reset, you can safely
            ignore this email — your password won&apos;t change.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            {siteName} &middot; If the button doesn&apos;t work, copy and paste this URL into your
            browser: {url}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const body: React.CSSProperties = {
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  backgroundColor: "#f9fafb",
};

const container: React.CSSProperties = {
  maxWidth: "560px",
  margin: "40px auto",
  backgroundColor: "#ffffff",
  borderRadius: "8px",
  padding: "40px",
  border: "1px solid #e5e7eb",
};

const h1: React.CSSProperties = {
  fontSize: "24px",
  fontWeight: "bold",
  color: "#111827",
  marginBottom: "16px",
};

const text: React.CSSProperties = {
  color: "#374151",
  fontSize: "14px",
  lineHeight: "24px",
  marginBottom: "24px",
};

const button: React.CSSProperties = {
  backgroundColor: "#000000",
  color: "#ffffff",
  borderRadius: "6px",
  padding: "12px 24px",
  fontSize: "14px",
  fontWeight: "600",
  textDecoration: "none",
  display: "inline-block",
};

const smallText: React.CSSProperties = {
  color: "#6b7280",
  fontSize: "12px",
  lineHeight: "20px",
};

const hr: React.CSSProperties = {
  borderColor: "#e5e7eb",
  margin: "24px 0",
};

const footer: React.CSSProperties = {
  color: "#9ca3af",
  fontSize: "11px",
  lineHeight: "18px",
};
