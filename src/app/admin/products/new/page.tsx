import type { Metadata } from "next";
import { ProductFormView } from "@/components/admin/products";

export const instant = false;
export const metadata: Metadata = { title: "Add product" };

export default function NewProductPage() {
  return <ProductFormView />;
}
