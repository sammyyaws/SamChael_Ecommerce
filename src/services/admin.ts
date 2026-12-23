/** Admin dashboard API calls (/api/admin/...). The admin needs the real API; it has no mock mode. */

import { api, ApiError, toQueryString } from "@/lib/api";
import type {
  ActivityEntry,
  AdminFaq,
  AdminNotification,
  AdminPayment,
  AdminReview,
  Announcement,
  Banner,
  Broadcast,
  Campaign,
  CmsPage,
  DeliveryZone,
  PaymentSummary,
  PickupLocation,
  PickupLookup,
  PromoCode,
  ReportData,
  ReviewStat,
  Rider,
  StoreSettingsData,
  Ticket,
  TicketDetail,
  AdminCategory,
  AdminCustomer,
  AdminCustomerDetail,
  AdminMe,
  AdminOrder,
  AdminOrderDetail,
  AdminProduct,
  AdminProductDetail,
  DashboardData,
  InventorySummary,
  Page,
  RoleCatalog,
  StaffMember,
  StockMovement,
} from "@/types/admin";

type Params = Record<string, string | number | string[] | undefined>;

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
const get = <T>(path: string, params: Params = {}) => api<T>(`/admin${path}${toQueryString(params)}`);
const send = <T>(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown) =>
  api<T>(`/admin${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Multipart upload (images). Lets the browser set the Content-Type boundary. */
async function upload<T>(path: string, form: FormData, method: "POST" | "PATCH" = "POST"): Promise<T> {
  const token = document.cookie
    .split("; ")
    .find((c) => c.startsWith("csrftoken="))
    ?.split("=")[1];
  const res = await fetch(`${API_URL}/admin${path}`, {
    method,
    body: form,
    credentials: "include",
    headers: token ? { "X-CSRFToken": decodeURIComponent(token) } : {},
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/** List/create/update/delete for a simple, unpaginated admin collection. */
function crud<T>(path: string) {
  return {
    list: () => get<T[]>(path),
    create: (body: Record<string, unknown>) => send<T>("POST", path, body),
    update: (id: number, body: Record<string, unknown>) => send<T>("PATCH", `${path}${id}/`, body),
    remove: (id: number) => send<void>("DELETE", `${path}${id}/`),
  };
}

export const adminApi = {
  me: () => get<AdminMe>("/me/"),
  roles: () => get<RoleCatalog>("/roles/"),
  dashboard: (params: Params) => get<DashboardData>("/dashboard/", params),

  products: (params: Params) => get<Page<AdminProduct>>("/products/", params),
  product: (id: number | string) => get<AdminProductDetail>(`/products/${id}/`),
  createProduct: (body: unknown) => send<AdminProductDetail>("POST", "/products/", body),
  updateProduct: (id: number, body: unknown) => send<AdminProductDetail>("PATCH", `/products/${id}/`, body),
  deleteProduct: (id: number) => send<void>("DELETE", `/products/${id}/`),
  bulkProducts: (body: { ids: number[]; action: string; category?: number }) => send<{ updated: number }>("POST", "/products/bulk/", body),
  uploadImages: (id: number, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("images", f));
    return upload<AdminProductDetail["images"]>(`/products/${id}/images/`, form);
  },
  addImageUrl: (id: number, imageUrl: string) => send<AdminProductDetail["images"]>("POST", `/products/${id}/images/`, { image_url: imageUrl }),
  deleteImage: (id: number, imageId: number) => send<void>("DELETE", `/products/${id}/images/${imageId}/`),

  categories: (params: Params = {}) => get<AdminCategory[]>("/categories/", params),
  saveCategory: (id: number | null, body: Record<string, unknown>, image?: File | null) => {
    if (image) {
      const form = new FormData();
      Object.entries(body).forEach(([k, v]) => form.append(k, v === null || v === undefined ? "" : String(v)));
      form.append("image", image);
      return upload<AdminCategory>(id ? `/categories/${id}/` : "/categories/", form, id ? "PATCH" : "POST");
    }
    return id ? send<AdminCategory>("PATCH", `/categories/${id}/`, body) : send<AdminCategory>("POST", "/categories/", body);
  },
  deleteCategory: (id: number) => send<void>("DELETE", `/categories/${id}/`),

  orders: (params: Params) => get<Page<AdminOrder>>("/orders/", params),
  order: (ref: string) => get<AdminOrderDetail>(`/orders/${ref}/`),
  changeOrderStatus: (ref: string, body: { status: string; note?: string; restock?: boolean }) =>
    send<AdminOrderDetail>("POST", `/orders/${ref}/status/`, body),
  updateOrderNotes: (ref: string, notes: string) => send<AdminOrderDetail>("PATCH", `/orders/${ref}/`, { notes }),

  inventorySummary: () => get<InventorySummary>("/inventory/summary/"),
  stockMovements: (params: Params) => get<Page<StockMovement>>("/inventory/movements/", params),
  adjustStock: (body: { product: number; reason: string; quantity: number; note?: string }) =>
    send<StockMovement>("POST", "/inventory/adjust/", body),

  customers: (params: Params) => get<Page<AdminCustomer>>("/customers/", params),
  customer: (id: number | string) => get<AdminCustomerDetail>(`/customers/${id}/`),
  setCustomerActive: (id: number, isActive: boolean) => send<AdminCustomer>("PATCH", `/customers/${id}/`, { is_active: isActive }),

  staff: (params: Params = {}) => get<StaffMember[]>("/staff/", params),
  saveStaff: (id: number | null, body: Record<string, unknown>) =>
    id ? send<StaffMember>("PATCH", `/staff/${id}/`, body) : send<StaffMember>("POST", "/staff/", body),
  sendStaffReset: (id: number) => send<{ detail: string }>("POST", `/staff/${id}/send-reset/`),

  activity: (params: Params) => get<Page<ActivityEntry>>("/activity/", params),

  /* Order delivery & payment */
  updateDelivery: (ref: string, body: { rider?: number | null; tracking_number?: string; tracking_url?: string }) =>
    send<AdminOrderDetail>("PATCH", `/orders/${ref}/delivery/`, body),
  failedDelivery: (ref: string, note: string) => send<AdminOrderDetail>("POST", `/orders/${ref}/delivery/failed/`, { note }),
  recordPayment: (ref: string, body: { method: "cash" | "bank"; note?: string }) => send<AdminOrderDetail>("POST", `/orders/${ref}/record-payment/`, body),
  refundOrder: (ref: string, body: { amount?: string | null; note?: string }) => send<AdminOrderDetail>("POST", `/orders/${ref}/refund/`, body),
  changeOrderStatusFull: (ref: string, body: Record<string, unknown>) => send<AdminOrderDetail>("POST", `/orders/${ref}/status/`, body),

  /* Delivery & pickup */
  riders: crud<Rider>("/riders/"),
  zones: crud<DeliveryZone>("/delivery-zones/"),
  pickupLocations: crud<PickupLocation>("/pickup-locations/"),
  lookupPickup: (code: string) => get<PickupLookup>("/pickups/lookup/", { code }),
  collectPickup: (ref: string, body: { code: string; collected_by: string; note?: string; collect_cash?: boolean }) =>
    send<AdminOrderDetail>("POST", `/pickups/${ref}/collect/`, body),

  /* Payments */
  payments: (params: Params) => get<Page<AdminPayment>>("/payments/", params),
  paymentSummary: (params: Params) => get<PaymentSummary>("/payments/summary/", params),
  verifyPayment: (id: number) => send<AdminPayment>("POST", `/payments/${id}/verify/`),

  /* Notifications */
  notifications: (params: Params = {}) => get<Page<AdminNotification> & { unread: number }>("/notifications/", params),
  readNotifications: (ids: number[]) => send<void>("POST", "/notifications/read/", { ids }),
  readAllNotifications: () => send<void>("POST", "/notifications/read-all/"),

  /* Promotions */
  campaigns: crud<Campaign>("/campaigns/"),
  promoCodes: crud<PromoCode>("/promo-codes/"),
  broadcasts: () => get<Broadcast[]>("/broadcasts/"),
  sendBroadcast: (body: { subject: string; body: string }) => send<Broadcast>("POST", "/broadcasts/", body),

  /* Reviews */
  reviews: (params: Params) => get<Page<AdminReview>>("/reviews/", params),
  updateReview: (id: number, body: Partial<Pick<AdminReview, "is_approved" | "moderation_note">>) => send<AdminReview>("PATCH", `/reviews/${id}/`, body),
  replyReview: (id: number, reply: string) => send<AdminReview>("POST", `/reviews/${id}/reply/`, { reply }),
  deleteReview: (id: number) => send<void>("DELETE", `/reviews/${id}/`),
  reviewStats: () => get<ReviewStat[]>("/reviews/stats/"),

  /* Website content */
  announcements: crud<Announcement>("/announcements/"),
  banners: crud<Banner>("/banners/"),
  saveBanner: (id: number | null, body: Record<string, unknown>, image?: File | null) => {
    if (image) {
      const form = new FormData();
      Object.entries(body).forEach(([k, v]) => {
        if (v === null || v === undefined) form.append(k, "");
        else form.append(k, typeof v === "object" ? JSON.stringify(v) : String(v));
      });
      form.append("image", image);
      return upload<Banner>(id ? `/banners/${id}/` : "/banners/", form, id ? "PATCH" : "POST");
    }
    return id ? send<Banner>("PATCH", `/banners/${id}/`, body) : send<Banner>("POST", "/banners/", body);
  },
  pages: crud<CmsPage>("/pages/"),
  faqs: crud<AdminFaq>("/faqs/"),

  /* Support */
  tickets: (params: Params) => get<Page<Ticket>>("/support/", params),
  ticket: (ref: string) => get<TicketDetail>(`/support/${ref}/`),
  updateTicket: (ref: string, body: { status?: string; assigned_to?: number | null }) => send<Ticket>("PATCH", `/support/${ref}/`, body),
  replyTicket: (ref: string, body: { body: string; internal: boolean }) => send<TicketDetail>("POST", `/support/${ref}/reply/`, body),

  /* Reports */
  reports: () => get<{ key: string; label: string }[]>("/reports/"),
  report: (kind: string, params: Params) => get<ReportData>(`/reports/${kind}/`, params),
  reportExportUrl: (kind: string, params: Params, format: "csv" | "xlsx" | "pdf") =>
    `${API_URL}/admin/reports/${kind}/${toQueryString({ ...params, export: format })}`,

  /* Settings */
  settings: () => get<StoreSettingsData>("/settings/"),
  saveSettings: (body: Record<string, unknown>, logo?: File | null) => {
    if (logo) {
      const form = new FormData();
      Object.entries(body).forEach(([k, v]) => form.append(k, v === null || v === undefined ? "" : String(v)));
      form.append("logo", logo);
      return upload<StoreSettingsData>("/settings/", form, "PATCH");
    }
    return send<StoreSettingsData>("PATCH", "/settings/", body);
  },
};
