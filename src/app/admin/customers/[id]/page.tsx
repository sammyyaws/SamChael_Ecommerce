import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerDetailView } from "@/components/admin/customers";
import { Skeleton } from "@/components/ui";

export const instant = false;
export const metadata: Metadata = { title: "Customer" };

async function View({ params }: { params: PageProps<"/admin/customers/[id]">["params"] }) {
  const { id } = await params;
  return <CustomerDetailView id={id} />;
}

export default function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <View params={params} />
    </Suspense>
  );
}
