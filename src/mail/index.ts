import { Resend } from "resend";
import { siteConfig } from "@/config/site.config";
import { ResetPasswordTemplate } from "./templates/reset-password";
import { VerifyEmailTemplate } from "./templates/verify-email";

function getResend() {
  return new Resend(process.env.RESEND_API_KEY);
}

function getFrom() {
  return (
    process.env.RESEND_FROM || `${siteConfig.name} <noreply@${new URL(siteConfig.url).hostname}>`
  );
}

export async function sendVerificationEmail(
  email: string,
  name: string,
  url: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping email to", email);
    console.log("[Mail] Verification URL:", url);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Verify your email – ${siteConfig.name}`,
    react: VerifyEmailTemplate({ name, url, siteName: siteConfig.name }),
  });

  if (error) {
    console.error("[Mail] Failed to send verification email:", error);
    throw new Error("Failed to send verification email");
  }
}

export async function sendResetPasswordEmail(
  email: string,
  name: string,
  url: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping email to", email);
    console.log("[Mail] Reset URL:", url);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Reset your password – ${siteConfig.name}`,
    react: ResetPasswordTemplate({ name, url, siteName: siteConfig.name }),
  });

  if (error) {
    console.error("[Mail] Failed to send reset password email:", error);
    throw new Error("Failed to send reset password email");
  }
}
