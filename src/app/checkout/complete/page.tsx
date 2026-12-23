import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentCompleteView } from "@/components/sections/PaymentCompleteView";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

export default function PaymentCompletePage() {
  return (
    <Suspense>
      <PaymentCompleteView />
    </Suspense>
  );
}
