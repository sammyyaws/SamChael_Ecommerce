"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import Link from "next/link";
import { useState } from "react";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SubmitButton, TextAreaField } from "@/components/forms";
import { Badge, Card, Skeleton } from "@/components/ui";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { BadgeTone } from "@/types";
import type { Ticket, TicketStatus } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, DateTime, DefinitionList, FilterBar, FilterSelect, Pagination, Panel, SearchInput } from "./ui";

const PAGE_SIZE = 20;
export const TICKET_STATUSES: { value: TicketStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "waiting", label: "Waiting for customer" },
  { value: "resolved", label: "Resolved" },
];
const TONES: Record<TicketStatus, BadgeTone> = { open: "warning", in_progress: "secondary", waiting: "muted", resolved: "success" };
const CATEGORIES = [
  { value: "order", label: "An order" },
  { value: "delivery", label: "Delivery or pickup" },
  { value: "return", label: "Return or refund" },
  { value: "product", label: "A product" },
  { value: "complaint", label: "Complaint" },
  { value: "other", label: "Something else" },
];

function TicketBadge({ t }: { t: Pick<Ticket, "status" | "status_label"> }) {
  return <Badge tone={TONES[t.status]}>{t.status_label}</Badge>;
}

export function SupportListView() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("open-all");
  const [category, setCategory] = useState("");
  const [mine, setMine] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const query = { q: search, ...(status === "open-all" ? { open: "true" } : { status }), category, mine, page, page_size: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({ queryKey: ["admin", "tickets", query], queryFn: () => adminApi.tickets(query), placeholderData: keepPreviousData });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  return (
    <RequireAccess module="support">
      <AdminPageHeader title="Support" description="Messages from the Contact page. Replies go to the customer by email." />
      <FilterBar>
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Reference, name, email or order" />
        <FilterSelect label="Status" value={status} onChange={reset(setStatus)} placeholder="All" options={[{ value: "open-all", label: "Not resolved" }, ...TICKET_STATUSES]} />
        <FilterSelect label="About" value={category} onChange={reset(setCategory)} placeholder="Anything" options={CATEGORIES} />
        <FilterSelect label="Assigned" value={mine} onChange={reset(setMine)} placeholder="Anyone" options={[{ value: "true", label: "Assigned to me" }]} />
      </FilterBar>
      <DataTable<Ticket>
        caption="Support requests"
        rows={data?.results}
        loading={isLoading || isFetching}
        getRowId={(t) => t.reference}
        rowHref={(t) => `/admin/support/${t.reference}`}
        empty="No support requests here."
        columns={[
          { key: "ref", header: "Ref", cell: (t) => <span className="font-mono">{t.reference}</span>, hideOnMobile: true },
          { key: "subject", header: "Subject", cell: (t) => <span>{t.subject}<span className="block text-body-sm text-on-surface-variant">{t.name} · {t.category_label}</span></span> },
          { key: "status", header: "Status", cell: (t) => <TicketBadge t={t} /> },
          { key: "who", header: "Assigned", cell: (t) => t.assigned_to_email ?? "—", hideOnMobile: true },
          { key: "msgs", header: "Messages", align: "right", cell: (t) => <span className="tabular-nums">{t.message_count}</span>, hideOnMobile: true },
          { key: "at", header: "Updated", cell: (t) => <DateTime value={t.updated_at} /> },
        ]}
        footer={data && <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />}
      />
    </RequireAccess>
  );
}

export function SupportDetailView({ reference }: { reference: string }) {
  const queryClient = useQueryClient();
  const canManage = useCan("support", "manage");
  const key = ["admin", "ticket", reference];
  const { data: t, isLoading, error } = useQuery({ queryKey: key, queryFn: () => adminApi.ticket(reference) });
  const staff = useQuery({ queryKey: ["admin", "staff", {}], queryFn: () => adminApi.staff(), enabled: canManage });
  const update = useMutation({
    mutationFn: (body: { status?: string; assigned_to?: number | null }) => adminApi.updateTicket(reference, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["admin", "tickets"] });
    },
  });

  return (
    <RequireAccess module="support">
      {isLoading ? (
        <Skeleton className="h-96" />
      ) : !t ? (
        <Card padding="xl">{apiErrorMessage(error, "Support request not found.")}</Card>
      ) : (
        <>
          <AdminPageHeader
            back={{ href: "/admin/support", label: "All support requests" }}
            title={t.subject}
            description={
              <span className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-mono">{t.reference}</span> · <TicketBadge t={t} /> · opened <DateTime value={t.created_at} />
              </span>
            }
          />
          <div className="grid grid-cols-1 gap-gutter-lg xl:grid-cols-3">
            <div className="flex flex-col gap-gutter-lg xl:col-span-2">
              <Panel title="Conversation">
                <ol className="flex flex-col gap-gutter-md">
                  {t.messages.map((m) => (
                    <li
                      key={m.id}
                      className={cn(
                        "max-w-[85%] rounded-lg px-gutter-md py-gutter-sm",
                        m.from_customer ? "self-start bg-surface-container-low" : m.internal ? "self-end border border-dashed border-warning bg-[#fdf0d5]" : "self-end bg-primary text-on-primary",
                      )}
                    >
                      <p className={cn("mb-1 text-label-sm", m.from_customer || m.internal ? "text-on-surface-variant" : "text-on-primary-container")}>
                        {m.internal ? "Internal note · " : ""}
                        {m.author} · <DateTime value={m.created_at} />
                      </p>
                      <p className="whitespace-pre-line text-body-md">{m.body}</p>
                    </li>
                  ))}
                </ol>
              </Panel>
              {canManage && (
                <Panel title="Reply">
                  <Formik
                    initialValues={{ body: "", internal: false }}
                    validationSchema={Yup.object({ body: Yup.string().trim().required("Write a message") })}
                    onSubmit={async (values, { setStatus, resetForm }) => {
                      try {
                        queryClient.setQueryData(key, await adminApi.replyTicket(reference, values));
                        queryClient.invalidateQueries({ queryKey: ["admin", "tickets"] });
                        resetForm();
                        setStatus({ success: values.internal ? "Note added." : `Reply emailed to ${t.email}.` });
                      } catch (e) {
                        setStatus({ error: apiErrorMessage(e) });
                      }
                    }}
                  >
                    {({ values }) => (
                      <Form noValidate className="flex flex-col gap-gutter-md">
                        <FormStatus />
                        <TextAreaField name="body" label={values.internal ? "Note for the team" : `Message to ${t.name}`} rows={5} />
                        <CheckboxField name="internal" label="Internal note (the customer won't see it)" />
                        <SubmitButton className="self-start">{values.internal ? "Add note" : "Send reply"}</SubmitButton>
                      </Form>
                    )}
                  </Formik>
                </Panel>
              )}
            </div>
            <div className="flex flex-col gap-gutter-lg">
              <Panel title="Customer">
                <DefinitionList
                  items={[
                    { label: "Name", value: t.name },
                    { label: "Email", value: <a href={`mailto:${t.email}`} className="underline">{t.email}</a> },
                    ...(t.phone ? [{ label: "Phone", value: <a href={`tel:${t.phone}`} className="underline">{t.phone}</a> }] : []),
                    { label: "About", value: t.category_label },
                    ...(t.order_reference
                      ? [{ label: "Order", value: <Link href={`/admin/orders/${t.order_reference}`} className="font-mono underline">{t.order_reference}</Link> }]
                      : []),
                  ]}
                />
              </Panel>
              {canManage && (
                <Panel title="Handling">
                  <div className="flex flex-col gap-gutter-md">
                    <label className="flex flex-col gap-1 text-label-md">
                      Status
                      <select
                        className="rounded-sm border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md"
                        value={t.status}
                        disabled={update.isPending}
                        onChange={(e) => update.mutate({ status: e.target.value })}
                      >
                        {TICKET_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-label-md">
                      Assigned to
                      <select
                        className="rounded-sm border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md"
                        value={t.assigned_to ?? ""}
                        disabled={update.isPending}
                        onChange={(e) => update.mutate({ assigned_to: e.target.value ? Number(e.target.value) : null })}
                      >
                        <option value="">Nobody</option>
                        {(staff.data ?? [])
                          .filter((s) => s.is_active)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.full_name || s.email}
                            </option>
                          ))}
                      </select>
                    </label>
                    {update.error && <p className="text-body-sm text-error">{apiErrorMessage(update.error)}</p>}
                  </div>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </RequireAccess>
  );
}
