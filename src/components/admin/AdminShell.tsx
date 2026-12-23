"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { IconType } from "react-icons";
import {
  MdClose,
  MdLogout,
  MdMenu,
  MdOpenInNew,
  MdOutlineAdminPanelSettings,
  MdOutlineCategory,
  MdOutlineCheckroom,
  MdOutlineDashboard,
  MdOutlineHistory,
  MdOutlineInventory2,
  MdOutlinePeopleAlt,
  MdOutlineAssessment,
  MdOutlineLocalOffer,
  MdOutlineLocalShipping,
  MdOutlinePayments,
  MdOutlineRateReview,
  MdOutlineReceiptLong,
  MdOutlineSettings,
  MdOutlineSupportAgent,
  MdOutlineWeb,
} from "react-icons/md";
import { Button, Card, IconButton, Skeleton } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { useAdminMe, useCan } from "@/hooks/useAdmin";
import { ApiError, USE_MOCKS } from "@/lib/api";
import { cn } from "@/lib/utils";
import * as authService from "@/services/auth";
import { useAppDispatch } from "@/store/hooks";
import { signOut } from "@/store/slices/authSlice";
import type { AccessLevel, ModuleKey } from "@/types/admin";
import { NotificationBell } from "./notifications";
import { NoAccess } from "./ui";

export const ADMIN_NAV: { module: ModuleKey; label: string; href: string; icon: IconType }[] = [
  { module: "dashboard", label: "Overview", href: "/admin", icon: MdOutlineDashboard },
  { module: "orders", label: "Orders", href: "/admin/orders", icon: MdOutlineReceiptLong },
  { module: "delivery", label: "Delivery & Pickup", href: "/admin/delivery", icon: MdOutlineLocalShipping },
  { module: "payments", label: "Payments", href: "/admin/payments", icon: MdOutlinePayments },
  { module: "products", label: "Products", href: "/admin/products", icon: MdOutlineCheckroom },
  { module: "categories", label: "Categories", href: "/admin/categories", icon: MdOutlineCategory },
  { module: "inventory", label: "Inventory", href: "/admin/inventory", icon: MdOutlineInventory2 },
  { module: "customers", label: "Customers", href: "/admin/customers", icon: MdOutlinePeopleAlt },
  { module: "support", label: "Support", href: "/admin/support", icon: MdOutlineSupportAgent },
  { module: "promotions", label: "Promotions", href: "/admin/promotions", icon: MdOutlineLocalOffer },
  { module: "reviews", label: "Reviews", href: "/admin/reviews", icon: MdOutlineRateReview },
  { module: "content", label: "Website Content", href: "/admin/content", icon: MdOutlineWeb },
  { module: "reports", label: "Reports", href: "/admin/reports", icon: MdOutlineAssessment },
  { module: "staff", label: "Staff & Roles", href: "/admin/staff", icon: MdOutlineAdminPanelSettings },
  { module: "activity", label: "Activity Log", href: "/admin/activity", icon: MdOutlineHistory },
  { module: "settings", label: "Store Settings", href: "/admin/settings", icon: MdOutlineSettings },
];

function CenteredCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-gutter-lg">
      <Card padding="xl" className="flex max-w-md flex-col items-center gap-gutter-md text-center">
        {children}
      </Card>
    </div>
  );
}

export function AdminShellSkeleton() {
  return (
    <div className="flex min-h-screen" aria-busy>
      <Skeleton className="hidden h-screen w-64 rounded-none lg:block" />
      <div className="flex-1 p-gutter-xl">
        <Skeleton className="mb-gutter-lg h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

/** Wraps every /admin page: checks dashboard access, then renders the sidebar and top bar. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const me = useAdminMe();
  // The mobile menu belongs to the page it was opened on, so navigating closes it.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuOpen = menuFor === pathname;
  const setMenuOpen = (open: boolean) => setMenuFor(open ? pathname : null);
  const logout = useMutation({
    mutationFn: authService.logout,
    onSettled: () => {
      dispatch(signOut());
      queryClient.clear();
      router.push("/login");
    },
  });

  // Signed out: DRF answers 401/403 "credentials were not provided". Signed in without access: 403 with our message.
  const needsLogin =
    me.error instanceof ApiError &&
    (me.error.status === 401 || (me.error.status === 403 && JSON.stringify(me.error.data ?? "").includes("credentials")));

  useEffect(() => {
    if (needsLogin) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [needsLogin, pathname, router]);

  if (USE_MOCKS) {
    return (
      <CenteredCard>
        <h1 className="font-display text-headline-md">Admin needs the API</h1>
        <p className="text-body-md text-on-surface-variant">
          The dashboard works with the Django backend. Set <code className="font-mono">NEXT_PUBLIC_USE_MOCKS=false</code> and run the backend.
        </p>
        <Button href="/">Back to store</Button>
      </CenteredCard>
    );
  }

  if (me.isLoading || needsLogin) return <AdminShellSkeleton />;

  if (!me.data) {
    return (
      <CenteredCard>
        <h1 className="font-display text-headline-md">Staff only</h1>
        <p className="text-body-md text-on-surface-variant">This account doesn&apos;t have access to the {siteConfig.name} dashboard.</p>
        <div className="flex gap-gutter-sm">
          <Button href={`/login?next=${encodeURIComponent(pathname)}`} variant="outline">
            Sign in as staff
          </Button>
          <Button href="/">Back to store</Button>
        </div>
      </CenteredCard>
    );
  }

  const nav = ADMIN_NAV.filter((n) => me.data.access[n.module]);
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const sidebar = (
    <nav aria-label="Dashboard" className="flex h-full flex-col bg-primary text-on-primary">
      <div className="flex h-16 items-center justify-between px-gutter-lg">
        <Link href="/admin" className="font-display text-headline-sm tracking-tight">
          {siteConfig.wordmark}
        </Link>
        <span className="rounded-sm bg-primary-container px-2 py-0.5 text-label-sm text-on-primary-container">Admin</span>
      </div>
      <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-gutter-sm py-gutter-sm">
        {nav.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-gutter-sm rounded-sm px-3 py-2.5 text-label-lg transition-colors",
                isActive(href) ? "bg-primary-container text-on-primary" : "text-on-primary-container hover:bg-primary-container hover:text-on-primary",
              )}
            >
              <Icon aria-hidden className="text-[20px]" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="border-t border-primary-container p-gutter-md">
        <p className="truncate text-label-md">{me.data.full_name}</p>
        <p className="truncate text-body-sm text-on-primary-container">{me.data.role_label}</p>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block print:hidden">{sidebar}</aside>
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-72 max-w-[85vw]">{sidebar}</div>
          <button type="button" aria-label="Close menu" className="flex-1 bg-black/40" onClick={() => setMenuOpen(false)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 print:hidden items-center justify-between gap-gutter-sm border-b border-outline-variant bg-surface-container-lowest px-gutter-md md:px-gutter-xl">
          <IconButton
            label={menuOpen ? "Close menu" : "Open menu"}
            icon={menuOpen ? <MdClose /> : <MdMenu />}
            variant="ghost"
            className="lg:hidden"
            onClick={() => setMenuOpen(!menuOpen)}
          />
          <span className="hidden text-body-sm text-on-surface-variant lg:block">
            Signed in as <strong className="text-on-surface">{me.data.email}</strong>
          </span>
          <div className="flex items-center gap-gutter-sm">
            <NotificationBell />
            <Button href="/" variant="ghost" size="sm" rightIcon={<MdOpenInNew aria-hidden />} className="hidden sm:inline-flex">
              View store
            </Button>
            <Button variant="outline" size="sm" leftIcon={<MdLogout aria-hidden />} loading={logout.isPending} onClick={() => logout.mutate()}>
              Sign out
            </Button>
          </div>
        </header>
        <main className="flex-1 px-gutter-md py-gutter-lg md:px-gutter-xl md:py-gutter-xl print:p-0">{children}</main>
      </div>
    </div>
  );
}

/** Renders children only if the staff member has access to the module. */
export function RequireAccess({ module, level = "view", children }: { module: ModuleKey; level?: AccessLevel; children: ReactNode }) {
  const allowed = useCan(module, level);
  const label = ADMIN_NAV.find((n) => n.module === module)?.label.toLowerCase();
  return allowed ? <>{children}</> : <NoAccess what={label} />;
}
