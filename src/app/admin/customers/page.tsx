import type { Metadata } from "next";
import { CustomersListView } from "@/components/admin/customers";

export const instant = false;
export const metadata: Metadata = { title: "Customers" };

export default function Page() {
  return <CustomersListView />;
}
