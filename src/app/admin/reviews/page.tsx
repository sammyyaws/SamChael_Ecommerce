import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewsView } from "@/components/admin/reviews";

export const instant = false;
export const metadata: Metadata = { title: "Reviews" };

export default function Page() {
  return (
    <Suspense>
      <ReviewsView />
    </Suspense>
  );
}
