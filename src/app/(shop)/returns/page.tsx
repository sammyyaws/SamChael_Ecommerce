import type { Metadata } from "next";
import { ContentPageView } from "@/components/sections/content";

export const metadata: Metadata = { title: "Returns & Lace Hygiene Policy", description: "How to return or exchange an item." };

export default function Page() {
  return <ContentPageView slug="returns" eyebrow="Policies" />;
}
