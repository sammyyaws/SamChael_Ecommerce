import { api, mockDelay, USE_MOCKS } from "@/lib/api";
import { siteConfig } from "@/config/site";
import type { StoreInfo } from "@/types";

const MOCK_STORE: StoreInfo = {
  name: siteConfig.name,
  tagline: siteConfig.description,
  logo: null,
  contact: { email: "hello@samchael.com", phone: "+233 20 000 0000", whatsapp: "+233 20 000 0000", address: "Accra, Ghana", hours: "Mon–Sat: 10am–6pm", instagram: "", tiktok: "" },
  currency: siteConfig.currency,
  taxRate: siteConfig.taxRate,
  taxLabel: "Tax",
  freeShippingThreshold: siteConfig.freeShippingThreshold,
  deliveryZones: [
    { id: 1, name: "Accra & Tema", areas: "", fee: 30, freeOver: null, estimatedDays: "1–2 business days" },
    { id: 2, name: "Kumasi", areas: "", fee: 50, freeOver: null, estimatedDays: "2–3 business days" },
    { id: 3, name: "Rest of Ghana", areas: "", fee: 70, freeOver: null, estimatedDays: "3–5 business days" },
  ],
  pickupLocations: [
    { id: 1, name: "SamChael Studio", address: "Accra", city: "Accra", phone: "", openingHours: "Mon–Sat 10am–6pm", instructions: "" },
  ],
  paymentMethods: { card: true, momo: true, cashOnDelivery: true, cashOnPickup: true },
};

/** Public store details: contact info, delivery zones, pickup points and payment methods. */
export async function getStoreInfo(): Promise<StoreInfo> {
  if (USE_MOCKS) {
    await mockDelay(100);
    return MOCK_STORE;
  }
  return api<StoreInfo>("/store/");
}
