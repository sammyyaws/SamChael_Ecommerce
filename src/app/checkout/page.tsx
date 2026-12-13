import type { Metadata } from "next";
import { CheckoutView } from "@/components/sections/CheckoutView";

export const metadata: Metadata = { title: "Bag & Checkout" };

export default function CheckoutPage() {
  return <CheckoutView />;
}
