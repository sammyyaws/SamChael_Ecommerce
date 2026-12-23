"use client";

import { useQuery } from "@tanstack/react-query";
import { getFaqs, getHomeContent, getPage } from "@/services/content";

export function useHomeContent() {
  return useQuery({ queryKey: ["content", "home"], queryFn: getHomeContent, staleTime: 5 * 60_000 });
}

export function usePage(slug: string) {
  return useQuery({ queryKey: ["content", "page", slug], queryFn: () => getPage(slug) });
}

export function useFaqs() {
  return useQuery({ queryKey: ["content", "faqs"], queryFn: getFaqs, staleTime: 5 * 60_000 });
}
