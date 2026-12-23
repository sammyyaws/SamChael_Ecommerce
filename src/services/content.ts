import { api, mockDelay, USE_MOCKS } from "@/lib/api";
import { homeContent } from "@/data/mock";
import type { ContentPage, Faq, HomeContent } from "@/types";

const MOCK_HOME: HomeContent = {
  announcements: [],
  hero: {
    ...homeContent.hero,
    primaryCta: homeContent.hero.primaryCta,
    secondaryCta: homeContent.hero.secondaryCta,
  },
  promos: [],
};

export async function getHomeContent(): Promise<HomeContent> {
  if (USE_MOCKS) return MOCK_HOME;
  return api("/content/home/");
}

export async function getPage(slug: string): Promise<ContentPage | null> {
  if (USE_MOCKS) {
    await mockDelay();
    return { slug, title: slug.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase()), summary: "", body: "This page's content comes from the dashboard (Website Content).", updatedAt: new Date().toISOString() };
  }
  try {
    return await api(`/content/pages/${slug}/`);
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

export async function getFaqs(): Promise<Faq[]> {
  if (USE_MOCKS) return [];
  return api("/content/faqs/");
}

export interface ContactValues {
  name: string;
  email: string;
  phone: string;
  orderReference: string;
  category: string;
  subject: string;
  message: string;
}

export async function sendContactMessage(v: ContactValues): Promise<{ reference: string; detail: string }> {
  if (USE_MOCKS) {
    await mockDelay(600);
    return { reference: "HELP-DEMO", detail: "Thanks! We've received your message and will reply by email." };
  }
  return api("/support/", {
    method: "POST",
    body: JSON.stringify({
      name: v.name,
      email: v.email,
      phone: v.phone,
      order_reference: v.orderReference,
      category: v.category,
      subject: v.subject,
      message: v.message,
    }),
  });
}
