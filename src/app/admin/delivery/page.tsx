import type { Metadata } from "next";
import { Suspense } from "react";
import { DeliveryView } from "@/components/admin/delivery";

export const instant = false;
export const metadata: Metadata = { title: "Delivery & Pickup" };

export default function Page() {
  return (
    <Suspense>
      <DeliveryView />
    </Suspense>
  );
}
