import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell, AdminShellSkeleton } from "@/components/admin/AdminShell";

// Admin pages wait for the signed-in staff member, so they can't render instantly ahead of time.
export const instant = false;
export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · SamChael Admin" },
  robots: { index: false, follow: false },
};

// The shell reads the URL and the signed-in user, so it streams in behind a skeleton.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
