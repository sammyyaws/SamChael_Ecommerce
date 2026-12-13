/**
 * Development mock data, shaped like the future Django API responses.
 * Images are the placeholder photography from the design template; replace
 * them with real product photos uploaded through the backend.
 */
import type { Bundle, Category, FilterGroup, Product, Review, Vertical } from "@/types";

const G = "https://lh3.googleusercontent.com/aida/";
export const IMAGES = {
  hero: G + "ALJJyrBg7CkMZUD1DrGNmGFZBKNGo53fx4CMuC8qYPLNsHvIbFLCz5Gc1LBN-Z_Fg6xq7EX9DbVwAivgCOTHMFvYDUw1m9YZcXPWc9Lalu2s5PoaE-d876SpX7xc1m5uOmw_TKj7mLSwz0eoKK6XqpUnRyezUUVFkcG7P9iildoT_zsuCeI62s0dv4sQUENI4O2IUziogJsUw0QA86Y64XLeS5_Vg2BLPgC5pHMZiGNynzNBz0EiUrxkDyCw",
  wigs: G + "ALJJyrDtWNbuT1H6D3ZiuX1qLoW_KXIYR4UOjD4h0iGx7CvOiwKCcjNA_Ed86XWysFTACk1ywOegLgn6W6f0hHsmj5JqdDOEKVvEXQShPzpErRpAlC9dc8jARms09myOWakvHHKnW9_j0nTI5zgGd8yTQV70IJ1tRCaE8WbLwGyF1sn9ybvUEa9IanZhTgy_ZGK8Rb4L_JOLMkKYRX6hxHSiJXf0SbbVR5WAqNbJZCcFNC56qIo",
  earrings: G + "ALJJyrCeAdwovxaJ70XhDJ5fsFznDk9tiEC6OgFsAUEJh7N9_bLurgSbNqiCqbnrVIju0X_2QM_DKpFMCpvpA7JTqEH7uukKHHpwMEFFHnd4FlgCQwy__hJNFAm6fF2i-Ni7gU_hHZ7sef4WiGecZB0ueu1oydEcFTCmNMorhnQ9cUc6qve3kHAZFUfO4tfgIUncJuswRedZMOAc6e7Txld-aHmVuELZUlM3Aopxvob1DaHFF4d3CGab",
  chains: G + "ALJJyrA6BPX-uHBVv7MDI92K4iEewPDFYVw3Qm_frh9D-efbDaave8gkyJ7ableDuIeK___zho4nFZ1hgjvvkB8rHyTPhN-BAXNb_FvLEdAl3XpnGEuKEcAmLKDkD3aL1X_IDyR8KZfh40jF8HhMhhIIkkrIK_TKFvVeMEs2zlzhJZuFBQGSc6rjDt0W6HDJLnrXFMrV-kfN-q6y-8VLwUwjZMu8lAwcPWXgrEym9-OyUNRolR7rkg",
  watches: G + "ALJJyrCTTSNjqTWf7Or6jc8RGE0mTz-q3Dkn2G7wrMF1_yN50GWCZp9Mo2CuhBz9xTtFMDdVBV6uOAG0Fl70WE4R1mQkDCn6wokDBi87JM1Fpq3ECjaS9zmiw1H95hcHBvqlx8-tsWW9YX1ck7LGg8lwAp6t8n48m3JUpMpx2Och9JVsbiFOfBPn2vai0d3xdZMqaUO_01IEoGq-8v97m3BqsCbGASMMspgTfyFKEU5loa6KZAiwf88",
  bags: G + "ALJJyrBdhCSvHxyyPHWC0YJnx8zhqdiY8k0OZtu7uoTuFcLHxeVUwYCpEEh_VYf2nFy1Zf4_QfmzaWGGjyMoyWAPj7Ux3kmUNDvMqHQH_oIxEorEUjJnHCvDKS5UPWZg9xV_jHJ4ZYZdOlj2yISdcznThbJB4mgGuRceb1uZUEQGHCMcblhwtinM31k5EM_J5sgnmC8LnpovCGJvoGc_L3g0864aIwbyyXjtYKDPisScB8NlgbM",
  wigBob: G + "ALJJyrD183Ti2cGxBYdAlNagLd8P34EVMaStImiGf_WtyX6wTKiHcfGVyIhqgY_3yaZyXzQqu93ZaTRdjIqvoF4IbiNzMR4cc3xj99LNmHGyyEUNRMu-fTC1r978ZMW4YOmkG-yUzzPpfqpXFrOfRmAa1Q62hnU7U6kvensTMOoavbJ2St_WEzsRfV_DcLgp0EG4nkmdFIgYBO6CaguXzpNgQZMgWLD_nfItHxlZpH-z-1Fp4ONWZkQ",
  ringSet: G + "ALJJyrCIHY6G3CNX-TpkkTYE9MTEIZDrKXnWBtyChTFW6Y62dwjuviQrv9aRzlogAKrM8aU5jRiLxZRyz2Of-kUNJT6LZdIeDOdtGYRuqDkS2j1QhSckgbJDPkUGzKSuRgiZPubA0Ob3xG_YoqSHVXHg-HvyW5h8OhcyCmX1kTfYAwUpM9bCPaccZUoldklVaooS0VV3k5OrVnQuWPFkDAqmVYjo7KHSKF3IbGBsdAv1EeuTF-UzYDXZ",
  bagCrossbody: G + "ALJJyrCUXmqWCq32Ob2JDX6EVIpdHYZ5ukd4r9RFw5HkeKx1hdrCoEaJuPnFTI99Jp_iAKnfV6l17KgUmv52WUUkJ0LukFtrMTQ9BQ1SThG3EhZRrwG6Xl9P_OVZ_6eGfGcx8TfQP-d-XFM2wUdj2l1byGtnok6BsLghQ-CVqVERf4gEr6C_n71XkIvTK9eZPAmsij7DbX6iF2pZzZLu3QrsHaS8Mdq8kaHgu5_y7SHeNsgRcbAGA-a7L5kGvrDkQA",
  review1: G + "ALJJyrB7NbXIXQqQPP3gNNxzyvHPR9PRdLMnzB4SKePSBOworjw9EXh0jq5JvpoX7Yt-e1WMO11EgWGZedv4fKfPaWOXnaMHkOxf4TWxEqoAaN-llXEYXCrzBKVhSkBKBtqiK7iSAFvFNicA47TtELYIAG7-_3oVKWVYgv3Hf91SJExsodxhgtIpbZc1tSCgU3HrYXUJ64sdXa15n0hBJCGy_yhN-CgU4XKE8GMslwUVaCkj4TVHbzvYX13oMVM",
};

export const categories: Category[] = [
  { slug: "wigs", name: "Wigs", tagline: "HD & Transparent Lace", image: IMAGES.wigs, vertical: "wigs" },
  { slug: "earrings", name: "Earrings", tagline: "18k Hoops & Studs", image: IMAGES.earrings, vertical: "jewelry" },
  { slug: "chains", name: "Chains", tagline: "Herringbone & Cuban", image: IMAGES.chains, vertical: "jewelry" },
  { slug: "watches", name: "Watches", tagline: "5ATM Sapphire Glass", image: IMAGES.watches, vertical: "jewelry" },
  { slug: "bags", name: "Bags", tagline: "Totes, Clutches & Crossbody", image: IMAGES.bags, vertical: "bags" },
];

export const verticals: { id: Vertical; label: string; title: string; description: string }[] = [
  {
    id: "wigs",
    label: "Wigs",
    title: "HD & Transparent Lace Wigs",
    description: "Pre-plucked 100% raw virgin hairlines tailored by lace type, length, texture, cap size, and density.",
  },
  {
    id: "jewelry",
    label: "Jewelry & Watches",
    title: "Fine Jewelry & Watches",
    description: "Tarnish-free 18k vermeil, sterling silver, and 5ATM timepieces made for daily wear.",
  },
  {
    id: "bags",
    label: "Bags",
    title: "Structured Leather Bags",
    description: "Full-grain calfskin totes, saddle crossbodies, and evening clutches.",
  },
];

const wigOptions = [
  { name: "Length", values: ['16"', '18"', '20"', '22"', '26"'], display: "pills" as const },
  { name: "Lace Type", values: ["13x6 HD Invisible Lace", "13x4 Transparent Swiss"], display: "select" as const },
  { name: "Cap Size", values: ['Medium (22.5")', 'Small (21.5")', 'Large (23.5")'], display: "select" as const },
];

export const products: Product[] = [
  {
    id: "p1", slug: "lumiere-22-body-wave", sku: "SC-WG-22HD", name: 'Lumiere 22" Body Wave',
    category: "wigs", vertical: "wigs", specs: "13x6 HD Lace · 180% Density",
    description: "100% unprocessed raw virgin hair knotted onto ultra-thin 13x6 HD Swiss lace. Pre-plucked hairline with adjustable elastic band for glueless wear.",
    price: 285, images: [IMAGES.wigs, IMAGES.hero], videoUrl: "#", rating: 4.9, reviewCount: 318, inStock: true,
    options: wigOptions,
    attributes: { laceType: "hd", length: "22", texture: "body-wave", capSize: "medium", density: "180" },
    popularity: 98, createdAt: "2026-11-20",
  },
  {
    id: "p2", slug: "sienna-chestnut-blunt-bob", sku: "SC-WG-14BOB", name: "Sienna Chestnut Blunt Bob",
    category: "wigs", vertical: "wigs", specs: "13x4 HD Lace · 180% Density",
    description: "A sleek 14-inch chestnut bob on 13x4 HD lace with a pre-plucked, bleached-knot hairline.",
    price: 248, images: [IMAGES.wigBob], badge: { label: "Bestseller" }, rating: 4.8, reviewCount: 204, inStock: true,
    options: [{ ...wigOptions[0], values: ['12"', '14"'] }, wigOptions[2]],
    attributes: { laceType: "hd", length: "14", texture: "silky-straight", capSize: "medium", density: "180" },
    popularity: 95, createdAt: "2026-10-02",
  },
  {
    id: "p3", slug: "verona-ring-trio", sku: "SC-RG-TRIO", name: "Verona 3-Piece Ring Trio",
    category: "earrings", vertical: "jewelry", specs: "18k Gold Vermeil · Sizes 5–9",
    description: "A stackable signet and solitaire trio in waterproof 18k gold vermeil.",
    price: 112, images: [IMAGES.ringSet], badge: { label: "Waterproof", tone: "secondary" }, rating: 4.7, reviewCount: 96, inStock: true,
    options: [{ name: "Ring Size", values: ["5", "6", "7", "8", "9"], display: "pills" }],
    attributes: { material: "vermeil", size: "size-6", waterResistant: "yes" },
    popularity: 80, createdAt: "2026-09-12",
  },
  {
    id: "p4", slug: "marais-saddle-crossbody", sku: "SC-BG-MARAIS", name: "Marais Saddle Crossbody",
    category: "bags", vertical: "bags", specs: "Full-Grain Calfskin · 24cm",
    description: "A camel saddle crossbody in full-grain calfskin with an adjustable strap.",
    price: 295, images: [IMAGES.bagCrossbody], rating: 4.8, reviewCount: 61, inStock: true,
    attributes: { silhouette: "crossbody", material: "calfskin" },
    popularity: 85, createdAt: "2026-10-28",
  },
  {
    id: "p5", slug: "etoile-champagne-watch", sku: "SC-WT-ETOILE", name: "Étoile Champagne Watch",
    category: "watches", vertical: "jewelry", specs: "316L Steel · 5ATM Resistant",
    description: "Champagne dial, sapphire glass and a gold-tone 316L steel bracelet, water resistant to 5ATM.",
    price: 220, images: [IMAGES.watches], badge: { label: "New Drop" }, rating: 4.9, reviewCount: 44, inStock: true,
    attributes: { material: "steel", waterResistant: "yes" },
    popularity: 90, createdAt: "2026-12-01",
  },
  {
    id: "p6", slug: "celeste-sculpted-hoops", sku: "SC-ER-CELESTE", name: "Celeste Sculpted Hoops",
    category: "earrings", vertical: "jewelry", specs: "18k Gold Vermeil · Waterproof",
    description: "25mm sculpted hoops in tarnish-free 18k gold vermeil.",
    price: 128, images: [IMAGES.earrings], rating: 4.9, reviewCount: 152, inStock: true,
    attributes: { material: "vermeil", waterResistant: "yes" },
    popularity: 92, createdAt: "2026-08-15",
  },
  {
    id: "p7", slug: "solstice-herringbone-chain", sku: "SC-CH-SOL45", name: "Solstice Herringbone Chain",
    category: "chains", vertical: "jewelry", specs: "18k Gold-Plated · 45cm",
    description: "A fluid 45cm herringbone chain that lies flat and layers cleanly.",
    price: 118, images: [IMAGES.chains], rating: 4.6, reviewCount: 88, inStock: true,
    options: [{ name: "Length", values: ["45cm", "50cm"], display: "pills" }],
    attributes: { material: "vermeil", size: "45cm", waterResistant: "yes" },
    popularity: 78, createdAt: "2026-07-30",
  },
  {
    id: "p8", slug: "solis-espresso-tote", sku: "SC-BG-SOLIS", name: "Solis Leather Tote",
    category: "bags", vertical: "bags", specs: "Full-Grain Calfskin · Fits 13\" Laptop",
    description: "A structured espresso tote, 32×24×12cm, that fits a 13-inch laptop.",
    price: 340, images: [IMAGES.bags], rating: 4.8, reviewCount: 73, inStock: true,
    attributes: { silhouette: "tote", material: "calfskin" },
    popularity: 88, createdAt: "2026-11-05",
  },
];

export const filterGroups: Record<Vertical, FilterGroup[]> = {
  wigs: [
    { id: "laceType", label: "Lace Type", type: "checkbox", options: [
      { value: "hd", label: "HD Invisible Lace" }, { value: "transparent", label: "Transparent Swiss Lace" } ] },
    { id: "length", label: "Length", type: "pill", options: ["12", "14", "22", "26", "30"].map((v) => ({ value: v, label: `${v}"` })) },
    { id: "texture", label: "Texture", type: "checkbox", options: [
      { value: "body-wave", label: "Body Wave" }, { value: "silky-straight", label: "Silky Straight" }, { value: "deep-curly", label: "Deep Curly" } ] },
    { id: "capSize", label: "Cap Size", type: "select", options: [
      { value: "medium", label: 'Medium Cap (22.5")' }, { value: "small", label: 'Small Cap (21.5")' }, { value: "large", label: 'Large Cap (23.5")' } ] },
    { id: "density", label: "Density", type: "select", options: [
      { value: "150", label: "150% Natural Density" }, { value: "180", label: "180% Full Density" }, { value: "250", label: "250% Luxe Volume" } ] },
  ],
  jewelry: [
    { id: "material", label: "Material", type: "checkbox", options: [
      { value: "vermeil", label: "18k Gold-Plated Vermeil" }, { value: "silver", label: "925 Sterling Silver" }, { value: "steel", label: "316L Stainless Steel" } ] },
    { id: "size", label: "Ring Size & Chain Length", type: "pill", options: [
      { value: "size-6", label: "Size 6" }, { value: "45cm", label: "45cm Chain" }, { value: "50cm", label: "50cm Chain" } ] },
    { id: "waterResistant", label: "Water Resistance", type: "checkbox", options: [{ value: "yes", label: "5ATM / Tarnish-Free" }] },
  ],
  bags: [
    { id: "silhouette", label: "Silhouette", type: "checkbox", options: [
      { value: "tote", label: "Structured Tote" }, { value: "crossbody", label: "Saddle Crossbody" }, { value: "clutch", label: "Evening Clutch" } ] },
    { id: "material", label: "Material", type: "checkbox", options: [{ value: "calfskin", label: "Full-Grain Calfskin" }] },
  ],
};

export const bundles: Bundle[] = [
  {
    id: "b1",
    eyebrow: "Curated Bundle · Save 15%",
    title: "The Parisian Evening Stack",
    description: "Pair our Étoile Champagne Watch, 45cm Herringbone Gold Chain, and Espresso Solis Tote in one coordinated set.",
    productSlugs: ["etoile-champagne-watch", "solstice-herringbone-chain", "solis-espresso-tote"],
    discountPercent: 15,
  },
];

/** Sample reviews for layout only. Replace with real customer reviews from the API. */
export const reviews: Review[] = [
  {
    id: "r1", productSlug: "lumiere-22-body-wave", author: "Sample Customer", location: "Accra", variant: '22" HD Lace',
    rating: 5, image: IMAGES.review1,
    body: "The HD lace melted into my skin with zero glue, and the hoops haven't tarnished after a month of daily wear.",
  },
  { id: "r2", productSlug: "lumiere-22-body-wave", author: "Sample Customer", variant: '20" HD Lace', rating: 5,
    body: "True to length and holds a curl for days without heavy product." },
  { id: "r3", productSlug: "lumiere-22-body-wave", author: "Sample Customer", variant: '22" Medium Cap', rating: 5,
    body: "Arrived pre-plucked with the elastic band already stitched." },
];

export const homeContent = {
  hero: {
    eyebrow: "Autumn Adornment · 2026",
    title: "Crafted Hair, Fine Gold & Structured Leather",
    description:
      "Discover 13x6 HD Swiss lace wigs paired with tarnish-free 18k gold vermeil chains, 5ATM timepieces, and full-grain leather totes.",
    image: IMAGES.hero,
    imageAlt: "Model wearing an HD lace body wave wig, gold hoops, layered chains and a leather tote",
    primaryCta: { label: "Explore New Arrivals", href: "/collections/wigs" },
    secondaryCta: { label: "Shop the Look", href: "/#bundles" },
    stats: [
      { value: "180%–250%", label: "HD Lace Density" },
      { value: "18k Vermeil", label: "Waterproof Finish" },
      { value: "30 Days", label: "Easy Returns" },
    ],
    featured: { label: 'Featured: Lumiere 22" Body Wave & Solis Tote', price: 625 },
  },
};
