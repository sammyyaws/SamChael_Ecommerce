import type { Metadata } from "next";
import { ContentPageView } from "@/components/sections/content";

export const metadata: Metadata = { title: "Wig & Ring Sizing Guide", description: "Find your cap size, wig length and ring size." };

export default function Page() {
  return <ContentPageView slug="sizing" eyebrow="Fit Guide" />;
}
