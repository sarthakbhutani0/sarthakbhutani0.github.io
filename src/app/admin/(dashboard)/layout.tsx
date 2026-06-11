import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDashboardStats } from "@/lib/data";
import { AdminSidebar } from "@/components/admin/sidebar";
import { ToastProvider } from "@/components/ui/toast";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // The middleware already guards this route; this is defense in depth.
  const session = await getSession();
  if (!session) redirect("/admin/login");

  const stats = await getDashboardStats();

  return (
    <ToastProvider>
      <div className="min-h-screen lg:flex">
        <AdminSidebar unread={stats.unreadMessages} />
        <main className="min-w-0 flex-1 p-4 sm:p-8">{children}</main>
      </div>
    </ToastProvider>
  );
}
