"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Container, EmptyState, SectionHeader, Skeleton } from "@/components/ui";
import { formatPrice } from "@/lib/utils";
import * as authService from "@/services/auth";
import { getMyOrders } from "@/services/orders";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectUser, signOut } from "@/store/slices/authSlice";
import type { Order } from "@/types";

const statusTone: Record<Order["status"], "neutral" | "secondary" | "success" | "warning" | "danger" | "muted"> = {
  pending: "warning",
  confirmed: "secondary",
  processing: "secondary",
  ready: "secondary",
  shipped: "secondary",
  ready_for_pickup: "secondary",
  delivered: "success",
  picked_up: "success",
  cancelled: "danger",
  returned: "muted",
  refunded: "muted",
};

function OrderRow({ order }: { order: Order }) {
  return (
    <Card padding="lg" className="flex flex-col gap-gutter-sm sm:flex-row sm:items-center sm:justify-between">
      <div>
        <Link href={`/track?reference=${order.reference}`} className="font-mono text-mono-md hover:underline">
          {order.reference}
        </Link>
        <p className="text-body-sm text-on-surface-variant">
          {new Date(order.createdAt).toLocaleDateString()} · {order.items.reduce((n, i) => n + i.quantity, 0)} items
        </p>
      </div>
      <div className="flex items-center gap-gutter-md">
        <Badge tone={statusTone[order.status]}>{order.statusLabel}</Badge>
        <span className="font-mono text-mono-md tabular-nums">{formatPrice(order.total)}</span>
      </div>
    </Card>
  );
}

export function AccountView() {
  const user = useAppSelector(selectUser);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const orders = useQuery({ queryKey: ["orders", user?.id], queryFn: getMyOrders, enabled: !!user });
  const logout = useMutation({
    mutationFn: authService.logout,
    onSettled: () => {
      dispatch(signOut());
      router.push("/");
    },
  });

  if (!user) {
    return (
      <Container className="py-section">
        <EmptyState
          title="Sign in to see your account"
          description="View your orders and saved details."
          action={<Button href="/login?next=/account">Sign In</Button>}
        />
      </Container>
    );
  }

  return (
    <Container className="flex flex-col gap-gutter-xl py-section">
      <SectionHeader
        as="h1"
        eyebrow="Your Account"
        title={`Welcome, ${user.fullName}`}
        description={user.email}
        action={
          <div className="flex gap-gutter-sm">
            {user.isStaff && <Button href="/admin">Open dashboard</Button>}
            <Button variant="outline" loading={logout.isPending} onClick={() => logout.mutate()}>
              Sign Out
            </Button>
          </div>
        }
      />
      <section className="flex flex-col gap-gutter-md">
        <h2 className="font-display text-headline-sm">Orders</h2>
        {orders.isLoading ? (
          <Skeleton className="h-20" />
        ) : orders.data?.length ? (
          orders.data.map((o) => <OrderRow key={o.reference} order={o} />)
        ) : (
          <EmptyState title="No orders yet" action={<Button href="/collections/wigs">Start Shopping</Button>} />
        )}
      </section>
    </Container>
  );
}
