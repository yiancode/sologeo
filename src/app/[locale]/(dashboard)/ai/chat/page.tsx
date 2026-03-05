import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ChatInterface } from "@/components/ai/chat-interface";
import { getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "AI Chat" };

export default async function ChatPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const balance = await getBalance(session.user.id);

  return (
    <div className="flex flex-col h-screen">
      <ChatInterface initialBalance={balance} />
    </div>
  );
}
