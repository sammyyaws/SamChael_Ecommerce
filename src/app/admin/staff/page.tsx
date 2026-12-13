import type { Metadata } from "next";
import { StaffView } from "@/components/admin/staff";

export const instant = false;
export const metadata: Metadata = { title: "Staff & Roles" };

export default function Page() {
  return <StaffView />;
}
