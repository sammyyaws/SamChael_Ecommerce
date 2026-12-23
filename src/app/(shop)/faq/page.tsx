import type { Metadata } from "next";
import { FaqView } from "@/components/sections/content";

export const metadata: Metadata = { title: "FAQs", description: "Answers about orders, delivery, payment, wigs and jewelry." };

export default function Page() {
  return <FaqView />;
}
