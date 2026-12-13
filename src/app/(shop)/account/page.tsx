import type { Metadata } from "next";
import { AccountView } from "@/components/sections/AccountView";

export const metadata: Metadata = { title: "Your Account" };

export default function AccountPage() {
  return <AccountView />;
}
