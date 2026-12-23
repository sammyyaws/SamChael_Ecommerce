import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { siteConfig } from "@/config/site";
import { getCategories, getProducts } from "@/services/catalog";

const STATIC = ["", "/sizing", "/returns", "/faq", "/contact", "/track", "/pages/about", "/pages/delivery", "/pages/privacy", "/pages/terms"];

/** Store pages for search engines. Regenerated hourly; if the API is down it still lists the fixed pages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  const url = (path: string) => `${siteConfig.url}${path}`;
  const entries: MetadataRoute.Sitemap = STATIC.map((path) => ({ url: url(path || "/"), changeFrequency: path ? "monthly" : "daily", priority: path ? 0.5 : 1 }));
  try {
    const [categories, products] = await Promise.all([getCategories(), getProducts({ pageSize: 500 })]);
    entries.push(...categories.map((c) => ({ url: url(`/collections/${c.slug}`), changeFrequency: "weekly" as const, priority: 0.8 })));
    entries.push(
      ...products.results.map((p) => ({
        url: url(`/products/${p.slug}`),
        lastModified: p.createdAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
        images: p.images.slice(0, 1),
      })),
    );
  } catch {
    // Catalog unavailable: the fixed pages are still worth listing.
  }
  return entries;
}
