export type Vertical = "wigs" | "jewelry" | "bags";

export interface Category {
  slug: string;
  name: string;
  tagline: string;
  image: string;
  vertical: Vertical;
}

export type BadgeTone = "neutral" | "secondary" | "success" | "warning" | "danger" | "muted";

export interface ProductBadge {
  label: string;
  tone?: BadgeTone;
}

/** A selectable product option such as Length, Lace Type or Ring Size. */
export interface ProductOption {
  name: string;
  values: string[];
  display?: "pills" | "select";
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  category: string;
  vertical: Vertical;
  /** Short spec line shown on cards, e.g. "13x6 HD Lace · 180% Density". */
  specs: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  videoUrl?: string;
  badge?: ProductBadge;
  rating?: number;
  reviewCount?: number;
  inStock: boolean;
  options?: ProductOption[];
  /** Filterable attributes, keyed by filter group id. */
  attributes: Record<string, string | string[]>;
  popularity?: number;
  createdAt?: string;
}

export interface Review {
  id: string;
  productSlug?: string;
  author: string;
  location?: string;
  variant?: string;
  rating: number;
  body: string;
  image?: string;
  verified?: boolean;
  /** The store's public reply. */
  reply?: string;
  createdAt?: string;
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

export interface HeroContent {
  eyebrow: string;
  title: string;
  description: string;
  image: string | null;
  imageAlt: string;
  primaryCta: { label: string; href: string } | null;
  secondaryCta: { label: string; href: string } | null;
  stats: { value: string; label: string }[];
}

export interface HomeContent {
  announcements: { message: string; link: string }[];
  hero: HeroContent | null;
  promos: (HeroContent & { id: number })[];
}

export interface ContentPage {
  slug: string;
  title: string;
  summary: string;
  body: string;
  updatedAt: string;
}

export interface Faq {
  id: number;
  question: string;
  answer: string;
  category: string;
}

export interface Bundle {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  productSlugs: string[];
  discountPercent: number;
}

export interface CartItem {
  /** Unique per product + selected options. */
  key: string;
  productId: string;
  slug: string;
  name: string;
  image: string;
  specs: string;
  price: number;
  quantity: number;
  options: Record<string, string>;
  /** Set when added as part of a "Shop the Look" bundle, so the server applies the bundle price. */
  bundleId?: string;
}

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterGroup {
  id: string;
  label: string;
  type: "checkbox" | "pill" | "select";
  options: FilterOption[];
}

export type SortKey = "popularity" | "newest" | "price-asc" | "price-desc";

export type ActiveFilters = Record<string, string[]>;

export interface ProductQuery {
  vertical?: Vertical;
  category?: string;
  sort?: SortKey;
  filters?: ActiveFilters;
  page?: number;
  pageSize?: number;
  /** Search text. */
  q?: string;
  featured?: boolean;
}

export interface Paginated<T> {
  count: number;
  results: T[];
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  /** Has access to the admin dashboard. */
  isStaff?: boolean;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface OrderLine {
  productId: string | null;
  name: string;
  sku: string;
  image: string;
  options: Record<string, string>;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export type PaymentMethod = "card" | "momo" | "cash_delivery" | "cash_pickup";
export type Fulfilment = "delivery" | "pickup";

export interface Order {
  reference: string;
  status:
    | "pending"
    | "confirmed"
    | "processing"
    | "ready"
    | "shipped"
    | "ready_for_pickup"
    | "delivered"
    | "picked_up"
    | "cancelled"
    | "returned"
    | "refunded";
  statusLabel: string;
  paymentMethod: PaymentMethod | "bnpl";
  paymentMethodLabel?: string;
  paymentStatus: "unpaid" | "pending" | "paid" | "failed" | "partially_refunded" | "refunded";
  paymentStatusLabel?: string;
  fulfilment?: Fulfilment;
  deliveryZone?: string | null;
  pickupLocation?: { name: string; address: string; openingHours: string } | null;
  pickupCode?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  timeline?: { status: string; label: string; at: string }[];
  /** Set when the order is paid online: where to send the shopper, or why the payment couldn't start. */
  payment?: { authorizationUrl?: string; reference?: string; error?: string } | null;
  email: string;
  currency: string;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  promoCode: string | null;
  createdAt: string;
  items: OrderLine[];
  warnings?: string[];
}

export interface DeliveryZone {
  id: number;
  name: string;
  areas: string;
  fee: number;
  freeOver: number | null;
  estimatedDays: string;
}

export interface PickupLocation {
  id: number;
  name: string;
  address: string;
  city: string;
  phone: string;
  openingHours: string;
  instructions: string;
}

export interface StoreInfo {
  name: string;
  tagline: string;
  logo: string | null;
  contact: { email: string; phone: string; whatsapp: string; address: string; hours: string; instagram: string; tiktok: string };
  currency: string;
  taxRate: number;
  taxLabel: string;
  freeShippingThreshold: number | null;
  deliveryZones: DeliveryZone[];
  pickupLocations: PickupLocation[];
  paymentMethods: { card: boolean; momo: boolean; cashOnDelivery: boolean; cashOnPickup: boolean };
}

export interface Quote {
  currency: string;
  fulfilment: Fulfilment;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  promoCode: string | null;
  warnings: string[];
}

export interface PaymentResult {
  reference: string;
  status: "pending" | "success" | "failed" | "abandoned" | "reversed";
  message: string;
  orderReference: string;
  orderStatus: Order["status"];
  paymentStatus: Order["paymentStatus"];
  total: number;
  currency: string;
  email: string;
  detail?: string;
}
