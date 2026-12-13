import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetailView } from "@/components/admin/orders";
import { Skeleton } from "@/components/ui";

export const instant = false;
export const metadata: Metadata = { title: "Order" };

async function View({ params }: { params: PageProps<"/admin/orders/[reference]">["params"] }) {
  const { reference } = await params;
  return <OrderDetailView reference={reference} />;
}

export default function OrderPage({ params }: PageProps<"/admin/orders/[reference]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <View params={params} />
    </Suspense>
  );
}
