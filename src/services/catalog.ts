import { api, mockDelay, toQueryString, USE_MOCKS } from "@/lib/api";
import * as mock from "@/data/mock";
import type { Bundle, Category, FilterGroup, Paginated, Product, ProductQuery, Review, ReviewSummary, Vertical } from "@/types";

function applyQuery(all: Product[], q: ProductQuery): Paginated<Product> {
  let list = all;
  if (q.vertical) list = list.filter((p) => p.vertical === q.vertical);
  if (q.category) list = list.filter((p) => p.category === q.category);
  if (q.q) {
    const needle = q.q.toLowerCase();
    list = list.filter((p) => `${p.name} ${p.specs} ${p.sku}`.toLowerCase().includes(needle));
  }
  for (const [group, values] of Object.entries(q.filters ?? {})) {
    if (!values.length) continue;
    list = list.filter((p) => {
      const attr = p.attributes[group];
      const have = Array.isArray(attr) ? attr : attr ? [attr] : [];
      return values.some((v) => have.includes(v));
    });
  }
  const sorted = [...list];
  switch (q.sort) {
    case "newest":
      sorted.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
      break;
    case "price-asc":
      sorted.sort((a, b) => a.price - b.price);
      break;
    case "price-desc":
      sorted.sort((a, b) => b.price - a.price);
      break;
    default:
      sorted.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  }
  const size = q.pageSize ?? 12;
  const page = q.page ?? 1;
  return { count: sorted.length, results: sorted.slice((page - 1) * size, page * size) };
}

export async function getProducts(q: ProductQuery = {}): Promise<Paginated<Product>> {
  if (USE_MOCKS) {
    await mockDelay();
    return applyQuery(mock.products, q);
  }
  const filterParams = Object.fromEntries(Object.entries(q.filters ?? {}).map(([k, v]) => [k, v]));
  return api(
    `/products/${toQueryString({
      vertical: q.vertical,
      category: q.category,
      ordering: q.sort,
      page: q.page,
      page_size: q.pageSize,
      q: q.q,
      featured: q.featured ? "true" : undefined,
      ...filterParams,
    })}`,
  );
}

export async function getProduct(slug: string): Promise<Product | null> {
  if (USE_MOCKS) {
    await mockDelay();
    return mock.products.find((p) => p.slug === slug) ?? null;
  }
  return api(`/products/${slug}/`);
}

export async function getProductsBySlugs(slugs: string[]): Promise<Product[]> {
  if (USE_MOCKS) {
    await mockDelay();
    return slugs.map((s) => mock.products.find((p) => p.slug === s)).filter((p): p is Product => !!p);
  }
  return api(`/products/${toQueryString({ slug: slugs })}`).then((r) => (r as Paginated<Product>).results);
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  if (!ids.length) return [];
  if (USE_MOCKS) {
    await mockDelay();
    return ids.map((id) => mock.products.find((p) => p.id === id)).filter((p): p is Product => !!p);
  }
  return api(`/products/${toQueryString({ id: ids })}`).then((r) => (r as Paginated<Product>).results);
}

export async function getCategories(): Promise<Category[]> {
  if (USE_MOCKS) return mock.categories;
  return api("/categories/");
}

export async function getFilterGroups(vertical: Vertical): Promise<FilterGroup[]> {
  if (USE_MOCKS) return mock.filterGroups[vertical];
  return api(`/filters/${toQueryString({ vertical })}`);
}

export async function getBundles(): Promise<Bundle[]> {
  if (USE_MOCKS) return mock.bundles;
  return api("/bundles/");
}

export async function getReviews(productSlug?: string): Promise<Review[]> {
  if (USE_MOCKS) {
    await mockDelay();
    return productSlug ? mock.reviews.filter((r) => r.productSlug === productSlug) : mock.reviews;
  }
  return api(`/reviews/${toQueryString({ product: productSlug })}`);
}

export async function getReviewSummary(productSlug: string): Promise<ReviewSummary> {
  if (USE_MOCKS) {
    const list = mock.reviews.filter((r) => r.productSlug === productSlug);
    const distribution = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 } as ReviewSummary["distribution"];
    list.forEach((r) => (distribution[String(r.rating) as keyof typeof distribution] += 1));
    const avg = list.length ? list.reduce((n, r) => n + r.rating, 0) / list.length : null;
    return { average: avg ? Math.round(avg * 10) / 10 : null, count: list.length, distribution };
  }
  return api(`/reviews/summary/${toQueryString({ product: productSlug })}`);
}

export async function createReview(body: { product: string; rating: number; body: string; variant?: string; location?: string }): Promise<{ detail: string }> {
  if (USE_MOCKS) {
    await mockDelay(500);
    return { detail: "Thanks! Your review will appear once it's approved." };
  }
  return api("/reviews/", { method: "POST", body: JSON.stringify(body) });
}
