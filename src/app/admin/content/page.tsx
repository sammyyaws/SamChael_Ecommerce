import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentView } from "@/components/admin/content";

export const instant = false;
export const metadata: Metadata = { title: "Website Content" };

export default function Page() {
  return (
    <Suspense>
      <ContentView />
    </Suspense>
  );
}
