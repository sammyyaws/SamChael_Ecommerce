import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchView } from "@/components/sections/SearchView";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <SearchView />
    </Suspense>
  );
}
