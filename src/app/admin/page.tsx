import type { Metadata } from "next";
import { OverviewView } from "@/components/admin/OverviewView";

export const instant = false;
export const metadata: Metadata = { title: "Overview" };

export default function AdminHome() {
  return <OverviewView />;
}
