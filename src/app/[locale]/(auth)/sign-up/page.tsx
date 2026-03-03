import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { siteConfig } from "@/config/site.config";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign Up",
};

export default async function SignUpPage() {
  const t = await getTranslations("auth");

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block text-2xl font-bold tracking-tight">
            {siteConfig.name}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">Create your account to get started</p>
        </div>

        <OAuthButtons callbackURL="/dashboard" />

        {siteConfig.auth.enabledProviders.includes("email") && (
          <>
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">
                  {t("orContinueWith")}
                </span>
              </div>
            </div>
            <SignUpForm />
          </>
        )}

        <p className="text-center text-sm text-muted-foreground">
          {t("hasAccount")}{" "}
          <Link href="/sign-in" className="underline underline-offset-4 hover:text-primary">
            {t("signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
