"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { MdRefresh } from "react-icons/md";
import { Badge, IconButton } from "@/components/ui";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { AdminPayment } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, DateRangeFilter, DateTime, daysAgo, FilterBar, FilterSelect, isoDate, Money, Pagination, Panel, SearchInput, StatCard } from "./ui";

const PAGE_SIZE = 20;
const METHOD_LABELS: Record<string, string> = { card: "Card", momo: "Mobile Money", mobile_money: "Mobile Money", cash: "Cash", bank: "Bank transfer", bank_transfer: "Bank transfer", ussd: "USSD" };
const methodLabel = (m: string) => METHOD_LABELS[m] ?? (m ? m.replace(/_/g, " ") : "Other");

function StatusBadge({ p }: { p: AdminPayment }) {
  const tone = p.status === "success" ? "success" : p.status === "failed" ? "danger" : p.status === "pending" ? "warning" : "muted";
  return <Badge tone={tone}>{p.status_label}</Badge>;
}

function Reconciliation({ range }: { range: { from: string; to: string } }) {
  const { data, isLoading } = useQuery({ queryKey: ["admin", "payments", "summary", range], queryFn: () => adminApi.paymentSummary(range) });
  return (
    <div className="mb-gutter-lg flex flex-col gap-gutter-lg">
      {data && !data.paystack_configured && (
        <p role="status" className="rounded-sm border border-warning bg-[#fdf0d5] p-gutter-md text-body-md text-warning">
          Paystack isn&apos;t connected yet, so card and Mobile Money checkout can&apos;t take payments. Add <code className="font-mono">PAYSTACK_SECRET_KEY</code> to the backend settings.
        </p>
      )}
      <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-3">
        <StatCard label="Received" value={<Money value={data?.received} />} loading={isLoading} />
        <StatCard label="Refunded" value={<Money value={data?.refunded} />} loading={isLoading} />
        <StatCard label="Net" value={<Money value={data?.net} />} loading={isLoading} />
      </div>
      <div className="grid grid-cols-1 gap-gutter-lg xl:grid-cols-2">
        <Panel title="By payment method" bodyClassName="p-0">
          <DataTable
            caption="Money by payment method"
            rows={data?.by_method}
            loading={isLoading}
            getRowId={(r) => `${r.kind}-${r.provider}-${r.method}`}
            empty="No successful payments in this period."
            columns={[
              { key: "m", header: "Method", cell: (r) => `${methodLabel(r.method)}${r.kind === "refund" ? " (refunds)" : ""}` },
              { key: "p", header: "Through", cell: (r) => (r.provider === "paystack" ? "Paystack" : r.provider === "cash" ? "Cash (staff)" : "Recorded by staff") },
              { key: "c", header: "Count", align: "right", cell: (r) => <span className="tabular-nums">{r.count}</span> },
              { key: "t", header: "Total", align: "right", cell: (r) => <Money value={r.kind === "refund" ? -r.total : r.total} /> },
            ]}
          />
        </Panel>
        <Panel title="Needs attention">
          {isLoading ? null : !data?.completed_but_unpaid.length && !data?.paid_without_payment_record.length ? (
            <p className="text-body-md text-on-surface-variant">Everything adds up: every completed order has its payment recorded.</p>
          ) : (
            <div className="flex flex-col gap-gutter-md text-body-md">
              {!!data?.completed_but_unpaid.length && (
                <div>
                  <p className="mb-gutter-xs text-label-lg">Delivered or collected, but not marked paid</p>
                  <ul className="flex flex-col gap-1">
                    {data.completed_but_unpaid.map((o) => (
                      <li key={o.reference} className="flex items-center justify-between gap-gutter-sm">
                        <Link href={`/admin/orders/${o.reference}`} className="font-mono underline">
                          {o.reference}
                        </Link>
                        <span className="truncate text-on-surface-variant">
                          {o.customer_name} · {o.payment_method}
                        </span>
                        <Money value={o.total} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!!data?.paid_without_payment_record.length && (
                <div>
                  <p className="mb-gutter-xs text-label-lg">Marked paid with no payment record</p>
                  <p className="flex flex-wrap gap-gutter-sm">
                    {data.paid_without_payment_record.map((r) => (
                      <Link key={r} href={`/admin/orders/${r}`} className="font-mono underline">
                        {r}
                      </Link>
                    ))}
                  </p>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export function PaymentsView() {
  const queryClient = useQueryClient();
  const canManage = useCan("payments", "manage");
  const [range, setRange] = useState({ from: daysAgo(30), to: isoDate(new Date()) });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [provider, setProvider] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const query = { ...range, q: search, status, kind, provider, page, page_size: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({ queryKey: ["admin", "payments", query], queryFn: () => adminApi.payments(query), placeholderData: keepPreviousData });
  const verify = useMutation({
    mutationFn: adminApi.verifyPayment,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "payments"] }),
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <RequireAccess module="payments">
      <AdminPageHeader title="Payments" description="Every payment and refund, and whether the money matches the orders." actions={<DateRangeFilter from={range.from} to={range.to} onChange={reset(setRange)} />} />
      <Reconciliation range={range} />
      <FilterBar>
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Reference, order or email" />
        <FilterSelect
          label="Status"
          value={status}
          onChange={reset(setStatus)}
          placeholder="All statuses"
          options={[
            { value: "success", label: "Successful" },
            { value: "pending", label: "Pending" },
            { value: "failed", label: "Failed" },
            { value: "abandoned", label: "Abandoned" },
          ]}
        />
        <FilterSelect
          label="Type"
          value={kind}
          onChange={reset(setKind)}
          placeholder="Payments & refunds"
          options={[
            { value: "charge", label: "Payments" },
            { value: "refund", label: "Refunds" },
          ]}
        />
        <FilterSelect
          label="Through"
          value={provider}
          onChange={reset(setProvider)}
          placeholder="All"
          options={[
            { value: "paystack", label: "Paystack" },
            { value: "cash", label: "Cash" },
            { value: "manual", label: "Bank transfer / other" },
          ]}
        />
      </FilterBar>
      {verify.error && <p className="mb-gutter-sm text-body-sm text-error">{apiErrorMessage(verify.error)}</p>}
      <DataTable<AdminPayment>
        caption="Payments"
        rows={data?.results}
        loading={isLoading || isFetching}
        getRowId={(p) => p.id}
        empty="No payments match these filters."
        columns={[
          { key: "ref", header: "Reference", cell: (p) => <span className="font-mono text-body-sm">{p.reference}</span>, hideOnMobile: true },
          {
            key: "order",
            header: "Order",
            cell: (p) => (
              <span>
                <Link href={`/admin/orders/${p.order_reference}`} className="font-mono underline">
                  {p.order_reference}
                </Link>
                <span className="block text-body-sm text-on-surface-variant">{p.customer_name}</span>
              </span>
            ),
          },
          { key: "method", header: "Method", cell: (p) => <span>{methodLabel(p.channel || p.method)}<span className="block text-body-sm text-on-surface-variant">{p.provider_label}</span></span>, hideOnMobile: true },
          { key: "status", header: "Status", cell: (p) => <span className="flex flex-col items-start gap-0.5"><StatusBadge p={p} />{p.kind === "refund" && <Badge tone="neutral">Refund</Badge>}</span> },
          { key: "amount", header: "Amount", align: "right", cell: (p) => <Money value={p.kind === "refund" ? -p.amount : p.amount} /> },
          { key: "date", header: "Date", cell: (p) => <DateTime value={p.paid_at ?? p.created_at} />, hideOnMobile: true },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "right",
            cell: (p) =>
              canManage &&
              p.provider === "paystack" &&
              p.status !== "success" && (
                <IconButton label={`Re-check ${p.reference} with Paystack`} icon={<MdRefresh />} size="sm" variant="ghost" onClick={() => verify.mutate(p.id)} disabled={verify.isPending} />
              ),
          },
        ]}
        footer={data && <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />}
      />
    </RequireAccess>
  );
}
