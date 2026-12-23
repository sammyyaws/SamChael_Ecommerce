"use client";

import { useQuery } from "@tanstack/react-query";
import { getStoreInfo } from "@/services/store";

export function useStoreInfo() {
  return useQuery({ queryKey: ["store"], queryFn: getStoreInfo, staleTime: 5 * 60_000 });
}
