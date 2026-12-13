"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { adminApi } from "@/services/admin";
import { formatCompactPrice, formatPrice } from "@/lib/utils";
import type { DashboardData } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { BarList, ColumnChart, type ColumnDatum } from "./charts";
import { DataTable } from "./DataTable";
import { AdminPageHeader, DateRangeFilter, DateTime, Money, OrderStatusBadge, Panel, StatCard, daysAgo, isoDate } from "./ui";

function parseLocal(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toColumns(data: DashboardData): ColumnDatum[] {
  const interval = data.range.interval;
  return data.series.map((p) => {
    const d = parseLocal(p.period);
    const label =
      interval === "year"
        ? String(d.getFullYear())
        : interval === "month"
          ? d.toLocaleDateString(undefined, { month: "short" })
          : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const fullLabel =
      interval === "year"
        ? String(d.getFullYear())
        : interval === "month"
          ? d.toLocaleDateString(undefined, { month: "long", year: "numeric" })
          : interval === "week"
            ? `Week of ${d.toLocaleDateString(undefined, { dateStyle: "medium" })}`
            : d.toLocaleDateString(undefined, { dateStyle: "medium" });
    return { key: p.period, label, fullLabel, value: p.revenue, details: [{ label: "Orders", value: String(p.orders) }] };
  });
}

export function OverviewView() {
  const [range, setRange] = useState({ from: daysAgo(30), to: isoDate(new Date()) });
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "dashboard", range],
    queryFn: () => adminApi.dashboard(range),
    placeholderData: keepPreviousData,
  });
  const t = data?.totals;
  const pipeline = data?.orders_by_status ?? [];

  return (
    <RequireAccess module="dashboard">
      <AdminPageHeader
        title="Overview"
        description="Sales and orders exclude cancelled, returned and refunded orders. Payments aren't connected yet, so sales include unpaid orders."
        actions={<DateRangeFilter from={range.from} to={range.to} onChange={setRange} />}
      />

      <div className="mb-gutter-lg grid grid-cols-2 gap-gutter-md lg:grid-cols-4">
        <StatCard label="Sales" value={t ? formatPrice(t.revenue) : "—"} hint={t ? `Avg order ${formatPrice(t.average_order_value)}` : undefined} loading={isLoading} />
        <StatCard label="Orders" value={t?.orders.toLocaleString() ?? "—"} href="/admin/orders" loading={isLoading} />
        <StatCard
          label="Customers"
          value={t?.customers.toLocaleString() ?? "—"}
          hint={t ? `${t.new_customers} new in this period` : undefined}
          href="/admin/customers"
          loading={isLoading}
        />
        <StatCard
          label="Products"
          value={t?.products.toLocaleString() ?? "—"}
          hint={t ? `${t.published_products} published` : undefined}
          href="/admin/products"
          loading={isLoading}
        />
      </div>

      <div className="mb-gutter-lg grid grid-cols-1 gap-gutter-lg xl:grid-cols-3">
        <Panel title="Sales over time" className="xl:col-span-2">
          {data ? (
            <ColumnChart data={toColumns(data)} valueLabel="Sales" formatValue={formatPrice} formatTick={formatCompactPrice} />
          ) : (
            <div className="h-60" />
          )}
        </Panel>
        <Panel title="Orders by status">
          <BarList
            items={pipeline.map((p) => ({
              key: p.status,
              label: <Link href={`/admin/orders?status=${p.status}`} className="hover:text-primary hover:underline">{p.label}</Link>,
              value: p.count,
            }))}
          />
        </Panel>
      </div>

      <div className="mb-gutter-lg grid grid-cols-1 gap-gutter-lg xl:grid-cols-3">
        <div className="xl:col-span-2">
          <h2 className="mb-gutter-sm text-title-md">Recent orders</h2>
          <DataTable
            caption="Recent orders"
            rows={data?.recent_orders}
            loading={isLoading}
            getRowId={(o) => o.reference}
            rowHref={(o) => `/admin/orders/${o.reference}`}
            empty="No orders yet."
            columns={[
              { key: "ref", header: "Order", cell: (o) => <span className="font-mono">{o.reference}</span> },
              { key: "customer", header: "Customer", cell: (o) => o.customer_name, hideOnMobile: true },
              { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} label={o.status_label} /> },
              { key: "total", header: "Total", align: "right", cell: (o) => <Money value={o.total} /> },
              { key: "date", header: "Placed", cell: (o) => <DateTime value={o.created_at} />, hideOnMobile: true },
            ]}
          />
        </div>
        <div className="flex flex-col gap-gutter-lg">
          <Panel title="Stock alerts" action={<Link href="/admin/inventory" className="text-label-md text-secondary underline underline-offset-4">Inventory</Link>}>
            <div className="mb-gutter-md grid grid-cols-2 gap-gutter-sm">
              <StatCard label="Low stock" value={t?.low_stock ?? "—"} tone={t?.low_stock ? "warning" : undefined} href="/admin/products?stock=low" />
              <StatCard label="Out of stock" value={t?.out_of_stock ?? "—"} tone={t?.out_of_stock ? "danger" : undefined} href="/admin/products?stock=out" />
            </div>
            {data?.low_stock_products.length ? (
              <ul className="flex flex-col divide-y divide-outline-variant">
                {data.low_stock_products.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-gutter-sm py-2 text-body-sm">
                    <Link href={`/admin/products/${p.id}`} className="truncate hover:underline">
                      {p.name}
                    </Link>
                    <span className={p.stock === 0 ? "text-error" : "text-warning"}>{p.stock === 0 ? "Out" : `${p.stock} left`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-on-surface-variant">Everything is above its low-stock level.</p>
            )}
          </Panel>
          <Panel title="Best sellers">
            {data?.best_sellers.length ? (
              <ol className="flex flex-col divide-y divide-outline-variant">
                {data.best_sellers.map((b, i) => (
                  <li key={b.product} className="flex items-center justify-between gap-gutter-sm py-2 text-body-sm">
                    <span className="flex min-w-0 items-center gap-gutter-sm">
                      <span className="w-4 text-on-surface-variant tabular-nums">{i + 1}</span>
                      <Link href={`/admin/products/${b.product}`} className="truncate hover:underline">
                        {b.name}
                      </Link>
                    </span>
                    <span className="shrink-0 tabular-nums text-on-surface-variant">
                      {b.units} sold · <Money value={b.revenue} className="text-on-surface" />
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-body-sm text-on-surface-variant">No sales in this period.</p>
            )}
          </Panel>
        </div>
      </div>
    </RequireAccess>
  );
}
