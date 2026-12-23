export interface NavLink {
  label: string;
  href: string;
  highlight?: boolean;
}

export interface FooterColumn {
  title: string;
  links: NavLink[];
}

export const siteConfig = {
  name: "SamChael",
  /** Public address of the store, used for links in the sitemap and when shared on social media. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  wordmark: "SAMCHAEL",
  description:
    "Curated HD lace wigs, waterproof 18k vermeil jewelry, sapphire timepieces, and full-grain leather bags.",
  announcement: "Complimentary Express Shipping Over $200 · 30-Day Uncut Lace & Jewelry Returns",
  currency: process.env.NEXT_PUBLIC_CURRENCY ?? "USD",
  locale: process.env.NEXT_PUBLIC_LOCALE ?? "en-US",
  freeShippingThreshold: 200,
  taxRate: 0.08,
  nav: [
    { label: "Wigs", href: "/collections/wigs" },
    { label: "Earrings", href: "/collections/earrings" },
    { label: "Chains", href: "/collections/chains" },
    { label: "Watches", href: "/collections/watches" },
    { label: "Bags", href: "/collections/bags" },
    { label: "Shop the Look", href: "/#bundles", highlight: true },
  ] satisfies NavLink[],
  footer: {
    columns: [
      {
        title: "Collections",
        links: [
          { label: "HD Lace Wigs", href: "/collections/wigs" },
          { label: "Earrings & Rings", href: "/collections/earrings" },
          { label: "Layered Chains", href: "/collections/chains" },
          { label: "Watches", href: "/collections/watches" },
          { label: "Leather Bags", href: "/collections/bags" },
        ],
      },
      {
        title: "Sizing & Support",
        links: [
          { label: "Wig & Ring Sizing Guide", href: "/sizing" },
          { label: "Track Your Order", href: "/track" },
          { label: "Delivery & Pickup", href: "/pages/delivery" },
          { label: "Returns & Lace Hygiene Policy", href: "/returns" },
          { label: "FAQs", href: "/faq" },
          { label: "Contact & WhatsApp Concierge", href: "/contact" },
        ],
      },
    ] satisfies FooterColumn[],
    newsletter: {
      title: "Private Client List",
      description: "Early access to fresh wig drops and limited bag editions.",
    },
  },
} as const;
