import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductFormView } from "@/components/admin/products";
import { Skeleton } from "@/components/ui";

export const instant = false;
export const metadata: Metadata = { title: "Edit product" };

async function View({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  return <ProductFormView id={id} />;
}

export default function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <View params={params} />
    </Suspense>
  );
}
