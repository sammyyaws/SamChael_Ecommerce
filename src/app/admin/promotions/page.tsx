import type { Metadata } from "next";
import { Suspense } from "react";
import { PromotionsView } from "@/components/admin/promotions";

export const instant = false;
export const metadata: Metadata = { title: "Promotions" };

export default function Page() {
  return (
    <Suspense>
      <PromotionsView />
    </Suspense>
  );
}
