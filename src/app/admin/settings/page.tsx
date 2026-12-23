import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsView } from "@/components/admin/settings";

export const instant = false;
export const metadata: Metadata = { title: "Store Settings" };

export default function Page() {
  return (
    <Suspense>
      <SettingsView />
    </Suspense>
  );
}
