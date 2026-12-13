import { api, mockDelay, toQueryString, USE_MOCKS } from "@/lib/api";
import * as mock from "@/data/mock";
import type { Bundle, Category, FilterGroup, Paginated, Product, ProductQuery, Review, Vertical } from "@/types";

function applyQuery(all: Product[], q: ProductQuery): Paginated<Product> {
  let list = all;
  if (q.vertical) list = list.filter((p) => p.vertical === q.vertical);
  if (q.category) list = list.filter((p) => p.category === q.category);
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
