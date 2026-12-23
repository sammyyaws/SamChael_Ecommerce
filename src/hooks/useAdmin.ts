"use client";

import { useQuery } from "@tanstack/react-query";
import { USE_MOCKS } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { AccessLevel, ModuleKey } from "@/types/admin";

export function useAdminMe() {
  return useQuery({ queryKey: ["admin", "me"], queryFn: adminApi.me, enabled: !USE_MOCKS, retry: false, staleTime: 5 * 60_000 });
}

/** Whether the signed-in staff member has `level` access to `module`. */
export function useCan(module: ModuleKey, level: AccessLevel = "view"): boolean {
  const { data } = useAdminMe();
  const granted = data?.access[module];
  return granted === "manage" || (granted === "view" && level === "view");
}

export { useDebounced } from "./useDebounced";
