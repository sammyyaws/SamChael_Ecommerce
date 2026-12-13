import type { Metadata } from "next";
import { WishlistView } from "@/components/sections/WishlistView";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return <WishlistView />;
}
