import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { auth } from "@/lib/auth";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/sign-in");
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <DashboardSidebar userEmail={session.user.email} isAdmin={session.user.role === "admin"} />
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
