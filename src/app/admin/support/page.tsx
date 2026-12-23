import type { Metadata } from "next";
import { Suspense } from "react";
import { SupportListView } from "@/components/admin/support";

export const instant = false;
export const metadata: Metadata = { title: "Support" };

export default function Page() {
  return (
    <Suspense>
      <SupportListView />
    </Suspense>
  );
}
