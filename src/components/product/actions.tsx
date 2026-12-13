"use client";

import { useState } from "react";
import { MdFavorite, MdFavoriteBorder } from "react-icons/md";
import { Button, IconButton, type ButtonProps } from "@/components/ui";
import { formatPrice } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { addToCart } from "@/store/slices/cartSlice";
import { selectIsWishlisted, toggleWishlist } from "@/store/slices/wishlistSlice";
import type { Product } from "@/types";

export interface AddToBagButtonProps extends Omit<ButtonProps, "onClick"> {
  product: Product;
  options?: Record<string, string>;
  quantity?: number;
  /** Show the price in the label: "Add to Bag — $285.00". */
  showPrice?: boolean;
  onAdded?: () => void;
}

export function AddToBagButton({
  product,
  options,
  quantity = 1,
  showPrice,
  onAdded,
  children,
  ...rest
}: AddToBagButtonProps) {
  const dispatch = useAppDispatch();
  const [added, setAdded] = useState(false);
  const label = children ?? (showPrice ? `Add to Bag — ${formatPrice(product.price * quantity)}` : "Add to Bag");
  return (
    <Button
      disabled={!product.inStock}
      onClick={() => {
        dispatch(addToCart({ product, options, quantity }));
        setAdded(true);
        setTimeout(() => setAdded(false), 1500);
        onAdded?.();
      }}
      {...rest}
    >
      {!product.inStock ? "Sold Out" : added ? "Added ✓" : label}
    </Button>
  );
}

export function WishlistButton({ productId, className }: { productId: string; className?: string }) {
  const dispatch = useAppDispatch();
  const saved = useAppSelector(selectIsWishlisted(productId));
  return (
    <IconButton
      label={saved ? "Remove from wishlist" : "Save to wishlist"}
      icon={saved ? <MdFavorite className="text-secondary" /> : <MdFavoriteBorder />}
      aria-pressed={saved}
      onClick={() => dispatch(toggleWishlist(productId))}
      className={className}
    />
  );
}
