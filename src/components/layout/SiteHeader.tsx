"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MdClose, MdFavoriteBorder, MdMenu, MdOutlineSearch, MdOutlineShoppingBag, MdPersonOutline } from "react-icons/md";
import { Button, Container, IconButton } from "@/components/ui";
import { siteConfig, type NavLink } from "@/config/site";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { selectUser } from "@/store/slices/authSlice";
import { selectCartCount } from "@/store/slices/cartSlice";
import { selectWishlistCount } from "@/store/slices/wishlistSlice";
import { Logo } from "./Logo";

function NavItem({ link, active, onClick }: { link: NavLink; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={link.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "text-label-md transition-colors hover:text-secondary",
        active ? "text-secondary underline underline-offset-4" : link.highlight ? "text-secondary" : "text-on-surface",
      )}
    >
      {link.label}
    </Link>
  );
}

export function SiteHeader({ links = siteConfig.nav }: { links?: readonly NavLink[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const cartCount = useAppSelector(selectCartCount);
  const wishCount = useAppSelector(selectWishlistCount);
  const user = useAppSelector(selectUser);

  return (
    <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest">
      <Container className="flex h-16 items-center justify-between gap-gutter-md md:h-20">
        <div className="flex items-center gap-gutter-sm lg:hidden">
          <IconButton
            label={open ? "Close menu" : "Open menu"}
            icon={open ? <MdClose /> : <MdMenu />}
            variant="ghost"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          />
        </div>

        <nav aria-label="Primary" className="hidden items-center gap-gutter-lg lg:flex">
          {links.map((l) => (
            <NavItem key={l.href} link={l} active={pathname === l.href} />
          ))}
        </nav>

        <Logo className="lg:absolute lg:left-1/2 lg:-translate-x-1/2" />

        <div className="flex items-center gap-gutter-sm">
          <IconButton label="Search catalog" icon={<MdOutlineSearch />} className="hidden sm:inline-flex" />
          <IconButton label="Wishlist" icon={<MdFavoriteBorder />} badge={wishCount} href="/wishlist" className="hidden sm:inline-flex" />
          <IconButton label={user ? "Account" : "Sign in"} icon={<MdPersonOutline />} href={user ? "/account" : "/login"} className="hidden sm:inline-flex" />
          <Button href="/checkout" leftIcon={<MdOutlineShoppingBag className="text-title-md" aria-hidden />}>
            <span className="tabular-nums">
              <span className="hidden sm:inline">Bag </span>({cartCount})
            </span>
          </Button>
        </div>
      </Container>

      {open && (
        <nav aria-label="Mobile" className="border-t border-outline-variant bg-surface-container-lowest lg:hidden">
          <Container className="flex flex-col gap-gutter-md py-gutter-md">
            {links.map((l) => (
              <NavItem key={l.href} link={l} active={pathname === l.href} onClick={() => setOpen(false)} />
            ))}
            <div className="flex gap-gutter-sm border-t border-outline-variant pt-gutter-md sm:hidden">
              <Link href="/login" className="text-label-md" onClick={() => setOpen(false)}>
                {user ? "Account" : "Sign in"}
              </Link>
              <span aria-hidden>·</span>
              <Link href="/wishlist" className="text-label-md" onClick={() => setOpen(false)}>
                Wishlist ({wishCount})
              </Link>
            </div>
          </Container>
        </nav>
      )}
    </header>
  );
}
