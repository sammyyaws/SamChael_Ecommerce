import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentsView } from "@/components/admin/payments";

export const instant = false;
export const metadata: Metadata = { title: "Payments" };

export default function Page() {
  return (
    <Suspense>
      <PaymentsView />
    </Suspense>
  );
}
