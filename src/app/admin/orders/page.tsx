import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersListView } from "@/components/admin/orders";

export const instant = false;
export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <Suspense>
      <OrdersListView />
    </Suspense>
  );
}
