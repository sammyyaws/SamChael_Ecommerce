/** Admin dashboard types. The admin API uses snake_case keys. Money arrives as numbers. */

export type AccessLevel = "view" | "manage";
export type ModuleKey =
  | "dashboard"
  | "orders"
  | "delivery"
  | "payments"
  | "products"
  | "categories"
  | "inventory"
  | "customers"
  | "support"
  | "promotions"
  | "reviews"
  | "content"
  | "reports"
  | "staff"
  | "activity"
  | "settings";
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
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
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
  payment_method_label: string;
  payment_status_label: string;
  paid_at: string | null;
  amount_refunded: number;
  payments: OrderPayment[];
  delivery_zone_name: string;
  rider: number | null;
  rider_name: string | null;
  tracking_number: string;
  tracking_url: string;
  delivered_at: string | null;
  received_by: string;
  failed_deliveries: number;
  pickup_location_name: string;
  pickup_code: string;
  collected_at: string | null;
  collected_by: string;
  handed_over_by_email: string | null;
}

export type PaymentMethod = "card" | "momo" | "cash_delivery" | "cash_pickup" | "bnpl";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "failed" | "partially_refunded" | "refunded";

export interface OrderPayment {
  reference: string;
  kind: "charge" | "refund";
  provider: string;
  method: string;
  channel: string;
  amount: number;
  status: string;
  status_label: string;
  message: string;
  recorded_by: string | null;
  created_at: string;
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

/* ---------- Delivery & pickup ---------- */
export interface Rider {
  id: number;
  name: string;
  phone: string;
  company: string;
  is_active: boolean;
  active_deliveries: number;
}
export interface DeliveryZone {
  id: number;
  name: string;
  areas: string;
  fee: number;
  free_over: number | null;
  estimated_days: string;
  is_active: boolean;
  position: number;
}
export interface PickupLocation {
  id: number;
  name: string;
  address: string;
  city: string;
  phone: string;
  opening_hours: string;
  instructions: string;
  is_active: boolean;
  position: number;
}
export interface PickupLookup {
  reference: string;
  customer_name: string;
  total: number;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
}

/* ---------- Payments ---------- */
export interface AdminPayment {
  id: number;
  reference: string;
  order_reference: string;
  customer_name: string;
  kind: "charge" | "refund";
  kind_label: string;
  provider: string;
  provider_label: string;
  method: string;
  channel: string;
  provider_reference: string;
  amount: number;
  currency: string;
  status: "pending" | "success" | "failed" | "abandoned";
  status_label: string;
  message: string;
  note: string;
  recorded_by_email: string | null;
  paid_at: string | null;
  created_at: string;
}
export interface PaymentSummary {
  received: number;
  refunded: number;
  net: number;
  by_method: { kind: string; provider: string; method: string; total: number; count: number }[];
  by_status: { status: string; total: number; count: number }[];
  completed_but_unpaid: { reference: string; customer_name: string; total: number; payment_method: string; status: string }[];
  paid_without_payment_record: string[];
  paystack_configured: boolean;
}

/* ---------- Notifications ---------- */
export interface AdminNotification {
  id: number;
  kind: string;
  kind_label: string;
  title: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

/* ---------- Promotions ---------- */
export interface Campaign {
  id: number;
  name: string;
  description: string;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  running: boolean;
  code_count: number;
  uses: number;
  created_at: string;
}
export interface PromoCode {
  id: number;
  code: string;
  description: string;
  campaign: number | null;
  campaign_name: string | null;
  discount_type: "percent" | "fixed";
  percent_off: number | null;
  amount_off: number | null;
  max_discount: number | null;
  min_subtotal: number;
  products: number[];
  categories: number[];
  starts_at: string | null;
  ends_at: string | null;
  max_uses: number | null;
  times_used: number;
  is_active: boolean;
  summary: string;
  status: string;
}
export interface Broadcast {
  id: number;
  subject: string;
  body: string;
  audience: string;
  recipients: number;
  sent_by_email: string | null;
  sent_at: string;
}

/* ---------- Reviews ---------- */
export interface AdminReview {
  id: number;
  product: number;
  product_name: string;
  product_slug: string;
  author_name: string;
  user_email: string | null;
  location: string;
  variant: string;
  rating: number;
  body: string;
  image_src: string | null;
  is_approved: boolean;
  is_verified_purchase: boolean;
  moderation_note: string;
  reply: string;
  replied_at: string | null;
  replied_by_email: string | null;
  created_at: string;
}
export interface ReviewStat {
  product: number;
  product__name: string;
  count: number;
  average: number;
  five: number;
  four: number;
  three: number;
  two: number;
  one: number;
}

/* ---------- Website content ---------- */
export interface Announcement {
  id: number;
  message: string;
  link: string;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  position: number;
}
export interface Banner {
  id: number;
  placement: "hero" | "promo";
  eyebrow: string;
  title: string;
  subtitle: string;
  image_url: string;
  image_src: string | null;
  image_alt: string;
  cta_label: string;
  cta_link: string;
  secondary_label: string;
  secondary_link: string;
  stats: { value: string; label: string }[];
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  position: number;
}
export interface CmsPage {
  id: number;
  slug: string;
  title: string;
  summary: string;
  body: string;
  is_published: boolean;
  show_in_footer: boolean;
  position: number;
  updated_at: string;
}
export interface AdminFaq {
  id: number;
  question: string;
  answer: string;
  category: string;
  is_published: boolean;
  position: number;
}

/* ---------- Support ---------- */
export type TicketStatus = "open" | "in_progress" | "waiting" | "resolved";
export interface Ticket {
  id: number;
  reference: string;
  name: string;
  email: string;
  phone: string;
  order_reference: string;
  category: string;
  category_label: string;
  subject: string;
  status: TicketStatus;
  status_label: string;
  assigned_to: number | null;
  assigned_to_email: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
}
export interface TicketDetail extends Ticket {
  messages: { id: number; from_customer: boolean; internal: boolean; author: string; body: string; created_at: string }[];
}

/* ---------- Reports ---------- */
export interface ReportData {
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number | null)[][];
  totals: (string | number | null)[] | null;
}

/* ---------- Store settings ---------- */
export interface StoreSettingsData {
  store_name: string;
  tagline: string;
  logo_src: string | null;
  contact_email: string;
  contact_phone: string;
  whatsapp: string;
  address: string;
  operating_hours: string;
  currency: string;
  tax_rate: number;
  tax_label: string;
  free_shipping_threshold: number | null;
  allow_card: boolean;
  allow_momo: boolean;
  allow_cash_on_delivery: boolean;
  allow_cash_on_pickup: boolean;
  allow_pickup: boolean;
  staff_alert_emails: string;
  alert_new_orders: boolean;
  alert_low_stock: boolean;
  alert_payments: boolean;
  alert_cancellations: boolean;
  alert_support: boolean;
  customer_order_emails: boolean;
  customer_order_sms: boolean;
  sms_sender_id: string;
  staff_session_hours: number;
  unpaid_order_hours: number;
  [key: string]: unknown;
}
