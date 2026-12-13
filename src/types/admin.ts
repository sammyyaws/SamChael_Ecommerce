/** Admin dashboard types. The admin API uses snake_case keys. Money arrives as numbers. */

export type AccessLevel = "view" | "manage";
export type ModuleKey = "dashboard" | "products" | "categories" | "orders" | "inventory" | "customers" | "staff" | "activity";
export type Access = Partial<Record<ModuleKey, AccessLevel>>;

export type RoleKey = "super_admin" | "store_manager" | "order_manager" | "inventory_manager" | "finance_manager";

export interface AdminMe {
  id: number;
  email: string;
  full_name: string;
  role: RoleKey;
  role_label: string;
  access: Access;
  modules: { key: ModuleKey; label: string }[];
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type OrderStatus =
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

export interface AdminOrder {
  reference: string;
  status: OrderStatus;
  status_label: string;
  fulfilment_method: "delivery" | "pickup";
  payment_method: "card" | "momo" | "bnpl";
  payment_status: "unpaid" | "paid" | "refunded";
  customer_name: string;
  email: string;
  phone: string;
  total: number;
  currency: string;
  item_count: number;
  created_at: string;
}

export interface AdminOrderDetail extends AdminOrder {
  first_name: string;
  last_name: string;
  street: string;
  city: string;
  postal_code: string;
  subtotal: number;
  discount: number;
  promo_code: string;
  shipping: number;
  tax: number;
  notes: string;
  updated_at: string;
  items: {
    id: number;
    product: number | null;
    name: string;
    sku: string;
    image: string;
    options: Record<string, string>;
    unit_price: number;
    quantity: number;
    line_total: number;
    bundle: string | null;
  }[];
  events: { from_status: string; to_status: OrderStatus; to_label: string; note: string; actor: string | null; created_at: string }[];
  allowed_next: { value: OrderStatus; label: string }[];
  customer: { id: number; email: string; name: string } | null;
}

export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  tagline: string;
  vertical: "wigs" | "jewelry" | "bags";
  parent: number | null;
  parent_name: string | null;
  image_url: string;
  image_src: string;
  position: number;
  is_active: boolean;
  product_count: number;
}

export type ProductStatus = "published" | "draft" | "archived";
export type StockStatus = "ok" | "low" | "out";

export interface AdminProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  category: number;
  category_name: string;
  price: number;
  compare_at_price: number | null;
  cost_price: number | null;
  stock: number;
  low_stock_threshold: number;
  stock_status: StockStatus;
  is_active: boolean;
  is_archived: boolean;
  is_featured: boolean;
  is_bestseller: boolean;
  status: ProductStatus;
  image: string;
  updated_at: string;
}

export interface AdminProductDetail extends AdminProduct {
  specs: string;
  description: string;
  video_url: string;
  badge_label: string;
  badge_tone: "neutral" | "secondary" | "success";
  popularity: number;
  images: { id: number; src: string; image_url: string; alt: string; position: number }[];
  options: { name: string; values: string[]; display: "pills" | "select" }[];
  attributes: { key: string; value: string }[];
  created_at: string;
}

export interface StockMovement {
  id: number;
  product: number;
  product_name: string;
  product_sku: string;
  change: number;
  stock_after: number;
  reason: "arrival" | "sale" | "release" | "return" | "damaged" | "adjustment";
  reason_label: string;
  note: string;
  order_reference: string | null;
  actor_email: string | null;
  created_at: string;
}

export interface InventorySummary {
  units: number;
  cost_value: number;
  retail_value: number;
  products: number;
  low_stock: number;
  out_of_stock: number;
  missing_cost: number;
}

export interface AdminCustomer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  is_active: boolean;
  marketing_opt_in: boolean;
  date_joined: string;
  last_login: string | null;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
}

export interface AdminCustomerDetail extends AdminCustomer {
  addresses: { first_name: string; last_name: string; street: string; city: string; postal_code: string; phone: string }[];
  orders: AdminOrder[];
}

export interface StaffMember {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  role: RoleKey;
  role_label: string;
  admin_modules: Access | null;
  access: Access;
  is_active: boolean;
  is_superuser: boolean;
  last_login: string | null;
  date_joined: string;
}

export interface RoleCatalog {
  modules: { key: ModuleKey; label: string }[];
  roles: { value: RoleKey; label: string; description: string; access: Access; staff_count: number }[];
}

export interface ActivityEntry {
  id: number;
  actor: number | null;
  actor_email: string;
  action: string;
  module: string;
  object_type: string;
  object_id: string;
  object_repr: string;
  description: string;
  changes: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface DashboardData {
  range: { from: string; to: string; interval: "day" | "week" | "month" | "year" };
  totals: {
    revenue: number;
    orders: number;
    average_order_value: number;
    customers: number;
    new_customers: number;
    products: number;
    published_products: number;
    low_stock: number;
    out_of_stock: number;
  };
  orders_by_status: { status: OrderStatus; label: string; count: number }[];
  series: { period: string; revenue: number; orders: number }[];
  best_sellers: { product: number; name: string; sku: string; units: number; revenue: number }[];
  recent_orders: AdminOrder[];
  low_stock_products: { id: number; name: string; sku: string; stock: number; threshold: number }[];
}
