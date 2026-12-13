/** Admin dashboard API calls (/api/admin/...). The admin needs the real API; it has no mock mode. */

import { api, ApiError, toQueryString } from "@/lib/api";
import type {
  ActivityEntry,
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
};
