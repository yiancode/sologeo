import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ImageGenerator } from "@/components/ai/image-generator";
import { getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "AI Image Generation" };

export default async function ImagePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const balance = await getBalance(session.user.id);

  return (
    <div className="flex flex-col h-screen">
      <ImageGenerator initialBalance={balance} />
    </div>
  );
}
