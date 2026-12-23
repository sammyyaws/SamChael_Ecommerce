"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { MdOutlineFileDownload } from "react-icons/md";
import { buttonClasses } from "@/components/ui";
import { formatPrice } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, AdminTabs, DateRangeFilter, daysAgo, FilterBar, FilterSelect, isoDate, Panel, useTab } from "./ui";

const KINDS = ["sales", "orders", "products", "inventory", "customers", "payments", "delivery", "refunds"] as const;
type Kind = (typeof KINDS)[number];
const LABELS: Record<Kind, string> = {
  sales: "Sales",
  orders: "Orders",
  products: "Products",
  inventory: "Inventory",
  customers: "Customers",
  payments: "Payments",
  delivery: "Delivery",
  refunds: "Refunds",
};

/** Columns that hold money (the rest are counts, dates or text). */
const MONEY_COLUMNS = new Set(["Gross sales", "Discounts", "Delivery", "Tax", "Revenue", "Refunded", "Total", "Unit cost", "Value at cost", "Price", "Value at retail", "Spent in period", "Amount"]);
const isMoneyColumn = (name: string) => MONEY_COLUMNS.has(name);

function cell(value: string | number | null, money: boolean) {
  if (value === null || value === "") return "—";
  if (typeof value === "number") return <span className="tabular-nums">{money ? formatPrice(value) : value.toLocaleString()}</span>;
  return value;
}

export function ReportsView() {
  const [kind, setKind] = useTab(KINDS, "sales");
  const [range, setRange] = useState({ from: daysAgo(30), to: isoDate(new Date()) });
  const [interval, setInterval] = useState("day");
  const params = { from: range.from, to: range.to, ...(kind === "sales" ? { interval } : {}) };
  const { data, isLoading, isFetching } = useQuery({ queryKey: ["admin", "report", kind, params], queryFn: () => adminApi.report(kind, params), placeholderData: keepPreviousData });
  const money = (data?.columns ?? []).map(isMoneyColumn);

  return (
    <RequireAccess module="reports">
      <AdminPageHeader title="Reports" description="Pick a report and a date range, then download it for your accountant or records." />
      <AdminTabs<Kind> label="Reports" value={kind} onChange={setKind} tabs={KINDS.map((k) => ({ value: k, label: LABELS[k] }))} />
      <FilterBar>
        <DateRangeFilter from={range.from} to={range.to} onChange={setRange} />
        {kind === "sales" && (
          <FilterSelect
            label="Group by"
            value={interval}
            onChange={(v) => setInterval(v || "day")}
            options={[
              { value: "day", label: "Day" },
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
            ]}
          />
        )}
      </FilterBar>
      <Panel
        title={data ? <span>{data.title}<span className="block text-body-sm font-normal text-on-surface-variant">{data.subtitle}</span></span> : LABELS[kind]}
        action={
          <div className="flex flex-wrap gap-gutter-xs">
            {(["csv", "xlsx", "pdf"] as const).map((f) => (
              <a key={f} href={adminApi.reportExportUrl(kind, params, f)} className={buttonClasses({ variant: "outline", size: "sm" })} download>
                <MdOutlineFileDownload aria-hidden /> {f === "xlsx" ? "Excel" : f.toUpperCase()}
              </a>
            ))}
          </div>
        }
        bodyClassName="p-0"
      >
        <DataTable
          caption={data?.title ?? "Report"}
          rows={data ? [...data.rows.map((r, i) => ({ i, r, total: false })), ...(data.totals ? [{ i: -1, r: data.totals, total: true }] : [])] : undefined}
          loading={isLoading || isFetching}
          getRowId={(row) => row.i}
          empty="Nothing in this period."
          columns={(data?.columns ?? []).map((c, ci) => ({
            key: String(ci),
            header: c,
            align: ci > 0 && typeof data?.rows[0]?.[ci] === "number" ? ("right" as const) : ("left" as const),
            cell: (row: { r: (string | number | null)[]; total: boolean }) => <span className={row.total ? "font-semibold" : undefined}>{cell(row.r[ci], money[ci])}</span>,
          }))}
        />
      </Panel>
    </RequireAccess>
  );
}
