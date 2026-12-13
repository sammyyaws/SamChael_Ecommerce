"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@/components/ui";
import { useDebounced } from "@/hooks/useAdmin";
import { adminApi } from "@/services/admin";
import type { ActivityEntry } from "@/types/admin";
import { ADMIN_NAV, RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, DateRangeFilter, DateTime, FilterBar, FilterSelect, Pagination, SearchInput } from "./ui";

const PAGE_SIZE = 50;
const ACTIONS = [
  { value: "login", label: "Sign in" },
  { value: "logout", label: "Sign out" },
  { value: "create", label: "Created" },
  { value: "update", label: "Updated" },
  { value: "delete", label: "Deleted" },
  { value: "status", label: "Order status" },
  { value: "stock", label: "Stock change" },
  { value: "permissions", label: "Role / access change" },
  { value: "password_reset", label: "Password reset sent" },
];

function Changes({ entry }: { entry: ActivityEntry }) {
  const rows = Object.entries(entry.changes ?? {}).filter(([k]) => k !== "ids");
  if (!rows.length) return null;
  return (
    <ul className="mt-1 text-body-sm text-on-surface-variant">
      {rows.map(([k, v]) => (
        <li key={k}>
          <span className="font-mono text-mono-sm">{k}</span>:{" "}
          {Array.isArray(v) && v.length === 2 ? `${JSON.stringify(v[0])} → ${JSON.stringify(v[1])}` : JSON.stringify(v)}
        </li>
      ))}
    </ul>
  );
}

export function ActivityView() {
  const [q, setQ] = useState("");
  const [module, setModule] = useState("");
  const [action, setAction] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const query = { q: search, module, action, from: range.from, to: range.to, page, page_size: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["admin", "activity", query],
    queryFn: () => adminApi.activity(query),
    placeholderData: keepPreviousData,
  });

  return (
    <RequireAccess module="activity">
      <AdminPageHeader title="Activity Log" description="Every change staff make in the dashboard, plus staff sign-ins. Entries can't be edited or deleted." />
      <FilterBar>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search description or staff email" />
        <FilterSelect
          label="Section"
          value={module}
          onChange={(v) => { setModule(v); setPage(1); }}
          options={ADMIN_NAV.filter((n) => n.module !== "dashboard").map((n) => ({ value: n.module, label: n.label }))}
          placeholder="All sections"
        />
        <FilterSelect label="Action" value={action} onChange={(v) => { setAction(v); setPage(1); }} options={ACTIONS} placeholder="All actions" />
        <DateRangeFilter from={range.from} to={range.to} onChange={(r) => { setRange(r); setPage(1); }} presets={false} />
      </FilterBar>
      <DataTable
        caption="Activity log"
        rows={data?.results}
        loading={isLoading || isFetching}
        getRowId={(e) => e.id}
        empty="No activity matches."
        columns={[
          { key: "when", header: "When", cell: (e) => <DateTime value={e.created_at} />, className: "whitespace-nowrap" },
          { key: "who", header: "Staff", cell: (e) => e.actor_email || "System" },
          {
            key: "what",
            header: "What happened",
            cell: (e) => (
              <div>
                <p>{e.description}</p>
                <Changes entry={e} />
              </div>
            ),
          },
          { key: "section", header: "Section", cell: (e) => <Badge tone="muted">{ADMIN_NAV.find((n) => n.module === e.module)?.label ?? e.module}</Badge>, hideOnMobile: true },
          { key: "ip", header: "IP", cell: (e) => <span className="font-mono text-mono-sm">{e.ip_address ?? "—"}</span>, hideOnMobile: true },
        ]}
        footer={data && <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />}
      />
    </RequireAccess>
  );
}
