import type { Metadata } from "next";
import { Suspense } from "react";
import { InvoiceView } from "@/components/admin/orders";
import { Skeleton } from "@/components/ui";

export const instant = false;
export const metadata: Metadata = { title: "Invoice" };

async function View({ params }: { params: PageProps<"/admin/orders/[reference]/invoice">["params"] }) {
  const { reference } = await params;
  return <InvoiceView reference={reference} />;
}

export default function InvoicePage({ params }: PageProps<"/admin/orders/[reference]/invoice">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <View params={params} />
    </Suspense>
  );
}
