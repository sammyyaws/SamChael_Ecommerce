import type { Metadata } from "next";
import { CategoriesView } from "@/components/admin/categories";

export const instant = false;
export const metadata: Metadata = { title: "Categories" };

export default function Page() {
  return <CategoriesView />;
}
