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

export interface Order {
  reference: string;
  status: "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";
  statusLabel: string;
  paymentMethod: "card" | "momo" | "bnpl";
  paymentStatus: "unpaid" | "paid" | "refunded";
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
