"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import * as catalog from "@/services/catalog";
import type { ProductQuery, Vertical } from "@/types";

export const catalogKeys = {
  products: (q: ProductQuery) => ["products", q] as const,
  product: (slug: string) => ["product", slug] as const,
  productsBySlugs: (slugs: string[]) => ["products", "slugs", slugs] as const,
  categories: ["categories"] as const,
  filters: (v: Vertical) => ["filters", v] as const,
  bundles: ["bundles"] as const,
  reviews: (slug?: string) => ["reviews", slug ?? "all"] as const,
};

export function useProducts(query: ProductQuery = {}) {
  return useQuery({
    queryKey: catalogKeys.products(query),
    queryFn: () => catalog.getProducts(query),
    placeholderData: keepPreviousData,
  });
}

export function useProduct(slug: string) {
  return useQuery({ queryKey: catalogKeys.product(slug), queryFn: () => catalog.getProduct(slug), enabled: !!slug });
}

export function useProductsByIds(ids: string[]) {
  return useQuery({
    queryKey: ["products", "ids", ids] as const,
    queryFn: () => catalog.getProductsByIds(ids),
    placeholderData: keepPreviousData,
  });
}

export function useProductsBySlugs(slugs: string[]) {
  return useQuery({
    queryKey: catalogKeys.productsBySlugs(slugs),
    queryFn: () => catalog.getProductsBySlugs(slugs),
    enabled: slugs.length > 0,
  });
}

export function useCategories() {
  return useQuery({ queryKey: catalogKeys.categories, queryFn: catalog.getCategories });
}

export function useFilterGroups(vertical: Vertical) {
  return useQuery({ queryKey: catalogKeys.filters(vertical), queryFn: () => catalog.getFilterGroups(vertical) });
}

export function useBundles() {
  return useQuery({ queryKey: catalogKeys.bundles, queryFn: catalog.getBundles });
}

export function useReviews(productSlug?: string) {
  return useQuery({ queryKey: catalogKeys.reviews(productSlug), queryFn: () => catalog.getReviews(productSlug) });
}
