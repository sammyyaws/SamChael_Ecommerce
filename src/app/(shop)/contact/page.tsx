import type { Metadata } from "next";
import { ContactView } from "@/components/sections/content";

export const metadata: Metadata = { title: "Contact Us", description: "Get in touch with SamChael by WhatsApp, phone or email." };

export default function Page() {
  return <ContactView />;
}
