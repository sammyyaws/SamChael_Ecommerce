import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductsListView } from "@/components/admin/products";

export const instant = false;
export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <Suspense>
      <ProductsListView />
    </Suspense>
  );
}
