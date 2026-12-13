"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, Skeleton } from "@/components/ui";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { ActiveBadge, AdminPageHeader, DateTime, DefinitionList, FilterBar, FilterSelect, Modal, Money, OrderStatusBadge, Pagination, Panel, SearchInput, StatCard } from "./ui";

const PAGE_SIZE = 25;

export function CustomersListView() {
  const [q, setQ] = useState("");
  const [active, setActive] = useState("");
  const [ordering, setOrdering] = useState("-date_joined");
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const query = { q: search, active, ordering, page, page_size: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["admin", "customers", query],
    queryFn: () => adminApi.customers(query),
    placeholderData: keepPreviousData,
  });

  return (
    <RequireAccess module="customers">
      <AdminPageHeader title="Customers" description="Registered shoppers. Guest orders appear under Orders." />
      <FilterBar>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name, email or phone" />
        <FilterSelect
          label="Account"
          value={active}
          onChange={(v) => { setActive(v); setPage(1); }}
          options={[
            { value: "true", label: "Active" },
            { value: "false", label: "Deactivated" },
          ]}
          placeholder="All"
        />
        <FilterSelect
          label="Sort by"
          value={ordering}
          onChange={(v) => { setOrdering(v); setPage(1); }}
          options={[
            { value: "-date_joined", label: "Newest" },
            { value: "-total_spent", label: "Top spenders" },
            { value: "-order_count", label: "Most orders" },
            { value: "name", label: "Name" },
          ]}
        />
      </FilterBar>
      <DataTable
        caption="Customers"
        rows={data?.results}
        loading={isLoading || isFetching}
        getRowId={(c) => c.id}
        rowHref={(c) => `/admin/customers/${c.id}`}
        empty="No customers match."
        columns={[
          { key: "name", header: "Customer", cell: (c) => c.full_name },
          { key: "email", header: "Email", cell: (c) => c.email, hideOnMobile: true },
          { key: "orders", header: "Orders", align: "right", cell: (c) => <span className="tabular-nums">{c.order_count}</span> },
          { key: "spent", header: "Total spent", align: "right", cell: (c) => <Money value={c.total_spent} /> },
          { key: "joined", header: "Joined", cell: (c) => <DateTime value={c.date_joined} dateOnly />, hideOnMobile: true },
          { key: "status", header: "Account", cell: (c) => <ActiveBadge active={c.is_active} /> },
        ]}
        footer={data && <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />}
      />
    </RequireAccess>
  );
}

export function CustomerDetailView({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const canManage = useCan("customers", "manage");
  const { data: c, isLoading, error } = useQuery({ queryKey: ["admin", "customer", id], queryFn: () => adminApi.customer(id) });
  const [confirm, setConfirm] = useState(false);
  const toggle = useMutation({
    mutationFn: () => adminApi.setCustomerActive(c!.id, !c!.is_active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "customer", id] });
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
      setConfirm(false);
    },
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (!c) return <Card padding="xl">{apiErrorMessage(error, "Customer not found.")}</Card>;

  return (
    <RequireAccess module="customers">
      <AdminPageHeader
        back={{ href: "/admin/customers", label: "All customers" }}
        title={c.full_name}
        description={c.email}
        actions={
          <>
            <ActiveBadge active={c.is_active} />
            {canManage && (
              <Button variant="outline" onClick={() => setConfirm(true)}>
                {c.is_active ? "Deactivate account" : "Reactivate account"}
              </Button>
            )}
          </>
        }
      />
      <div className="mb-gutter-lg grid grid-cols-2 gap-gutter-md lg:grid-cols-4">
        <StatCard label="Orders" value={c.order_count} />
        <StatCard label="Total spent" value={<Money value={c.total_spent} />} hint="Excludes cancelled, returned and refunded" />
        <StatCard label="Customer since" value={<DateTime value={c.date_joined} dateOnly />} />
        <StatCard label="Last order" value={<DateTime value={c.last_order_at} dateOnly />} />
      </div>
      <div className="grid grid-cols-1 gap-gutter-lg xl:grid-cols-3">
        <div className="xl:col-span-2">
          <h2 className="mb-gutter-sm text-title-md">Order history</h2>
          <DataTable
            caption="Order history"
            rows={c.orders}
            getRowId={(o) => o.reference}
            rowHref={(o) => `/admin/orders/${o.reference}`}
            empty="No orders yet."
            columns={[
              { key: "ref", header: "Order", cell: (o) => <span className="font-mono">{o.reference}</span> },
              { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} label={o.status_label} /> },
              { key: "items", header: "Items", align: "right", cell: (o) => o.item_count, hideOnMobile: true },
              { key: "total", header: "Total", align: "right", cell: (o) => <Money value={o.total} /> },
              { key: "date", header: "Placed", cell: (o) => <DateTime value={o.created_at} /> },
            ]}
          />
        </div>
        <div className="flex flex-col gap-gutter-lg">
          <Panel title="Contact">
            <DefinitionList
              items={[
                { label: "Email", value: <a href={`mailto:${c.email}`} className="underline">{c.email}</a> },
                { label: "Phone", value: c.phone || "—" },
                { label: "Marketing", value: c.marketing_opt_in ? "Subscribed" : "Not subscribed" },
                { label: "Last sign in", value: <DateTime value={c.last_login} /> },
              ]}
            />
          </Panel>
          <Panel title="Delivery addresses">
            {c.addresses.length ? (
              <ul className="flex flex-col gap-gutter-md text-body-md">
                {c.addresses.map((a, i) => (
                  <li key={i}>
                    <p className="font-semibold">
                      {a.first_name} {a.last_name}
                    </p>
                    <p>{a.street}</p>
                    <p>
                      {a.city} {a.postal_code}
                    </p>
                    <p className="text-on-surface-variant">{a.phone}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-md text-on-surface-variant">Addresses appear here after the first order.</p>
            )}
          </Panel>
        </div>
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={c.is_active ? "Deactivate this account?" : "Reactivate this account?"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button loading={toggle.isPending} onClick={() => toggle.mutate()}>
              {c.is_active ? "Deactivate" : "Reactivate"}
            </Button>
          </>
        }
      >
        <p className="text-body-md">
          {c.is_active
            ? `${c.full_name} won't be able to sign in. Their orders stay as they are, and you can reactivate the account any time.`
            : `${c.full_name} will be able to sign in again.`}
        </p>
      </Modal>
    </RequireAccess>
  );
}
