"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import Link from "next/link";
import { useState } from "react";
import { MdStar } from "react-icons/md";
import * as Yup from "yup";
import { FormStatus, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Badge, Button, Card, Rating, Skeleton } from "@/components/ui";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { AdminReview } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, AdminTabs, DateTime, FilterBar, FilterSelect, Modal, Pagination, SearchInput, useTab } from "./ui";

const TABS = ["pending", "approved", "hidden", "ratings"] as const;
type Tab = (typeof TABS)[number];
const PAGE_SIZE = 15;

function ReviewItem({ r, canManage, onChanged }: { r: AdminReview; canManage: boolean; onChanged: () => void }) {
  const [dialog, setDialog] = useState<"hide" | "reply" | "delete" | null>(null);
  const update = useMutation({ mutationFn: (body: Parameters<typeof adminApi.updateReview>[1]) => adminApi.updateReview(r.id, body), onSuccess: onChanged });
  const remove = useMutation({ mutationFn: () => adminApi.deleteReview(r.id), onSuccess: onChanged });

  return (
    <Card padding="lg" className="flex flex-col gap-gutter-sm">
      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
        <div>
          <Rating value={r.rating} variant="full" />
          <p className="mt-1 text-label-lg">
            {r.author_name}
            {r.location && <span className="text-on-surface-variant"> · {r.location}</span>}
          </p>
          <p className="text-body-sm text-on-surface-variant">
            on{" "}
            <Link href={`/products/${r.product_slug}`} className="underline" target="_blank">
              {r.product_name}
            </Link>
            {r.variant && ` · ${r.variant}`} · <DateTime value={r.created_at} />
          </p>
        </div>
        <div className="flex flex-wrap gap-gutter-xs">
          {r.is_verified_purchase ? <Badge tone="success">Verified buyer</Badge> : <Badge tone="muted">Not a verified purchase</Badge>}
          {r.is_approved ? <Badge tone="secondary">Live</Badge> : r.moderation_note ? <Badge tone="danger">Hidden</Badge> : <Badge tone="warning">Waiting</Badge>}
        </div>
      </div>
      <p className="whitespace-pre-line text-body-md">{r.body}</p>
      {r.user_email && <p className="text-body-sm text-on-surface-variant">Account: {r.user_email}</p>}
      {r.moderation_note && <p className="text-body-sm text-error">Hidden because: {r.moderation_note}</p>}
      {r.reply && (
        <div className="rounded-sm border-l-2 border-secondary bg-surface-container-low px-gutter-md py-gutter-sm text-body-md">
          <p className="text-label-md">Your reply{r.replied_by_email ? ` (${r.replied_by_email})` : ""}</p>
          <p className="whitespace-pre-line">{r.reply}</p>
        </div>
      )}
      {canManage && (
        <div className="flex flex-wrap gap-gutter-sm border-t border-outline-variant pt-gutter-sm">
          {!r.is_approved && (
            <Button size="sm" loading={update.isPending} onClick={() => update.mutate({ is_approved: true, moderation_note: "" })}>
              Approve
            </Button>
          )}
          {(r.is_approved || !r.moderation_note) && (
            <Button size="sm" variant="outline" onClick={() => setDialog("hide")}>
              Hide
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setDialog("reply")}>
            {r.reply ? "Edit reply" : "Reply"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDialog("delete")}>
            Delete
          </Button>
        </div>
      )}
      {update.error && <p className="text-body-sm text-error">{apiErrorMessage(update.error)}</p>}

      <Modal open={dialog === "hide"} onClose={() => setDialog(null)} title="Hide this review">
        <Formik
          initialValues={{ note: "" }}
          validationSchema={Yup.object({ note: Yup.string().trim().required("Say why, for the team's records") })}
          onSubmit={async (v, { setStatus }) => {
            try {
              await update.mutateAsync({ is_approved: false, moderation_note: v.note });
              setDialog(null);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <TextField name="note" label="Reason" placeholder="e.g. Spam, personal details, abusive language" />
            <SubmitButton className="self-start">Hide review</SubmitButton>
          </Form>
        </Formik>
      </Modal>
      <Modal open={dialog === "reply"} onClose={() => setDialog(null)} title="Reply publicly">
        <Formik
          initialValues={{ reply: r.reply }}
          onSubmit={async (v, { setStatus }) => {
            try {
              await adminApi.replyReview(r.id, v.reply);
              onChanged();
              setDialog(null);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form className="flex flex-col gap-gutter-md">
            <FormStatus />
            <TextAreaField name="reply" label="Reply" rows={5} hint="Shown under the review on the product page. Leave empty to remove it." />
            <SubmitButton className="self-start">Save reply</SubmitButton>
          </Form>
        </Formik>
      </Modal>
      <Modal
        open={dialog === "delete"}
        onClose={() => setDialog(null)}
        title="Delete this review?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button loading={remove.isPending} onClick={() => remove.mutate()}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-body-md">It&apos;s removed for good. To keep a record, hide it instead.</p>
      </Modal>
    </Card>
  );
}

function ReviewList({ status }: { status: "pending" | "approved" | "hidden" }) {
  const queryClient = useQueryClient();
  const canManage = useCan("reviews", "manage");
  const [q, setQ] = useState("");
  const [rating, setRating] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const query = { status, q: search, rating, page, page_size: PAGE_SIZE };
  const { data, isLoading } = useQuery({ queryKey: ["admin", "reviews", query], queryFn: () => adminApi.reviews(query), placeholderData: keepPreviousData });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
  return (
    <>
      <FilterBar>
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Search reviews or products"
        />
        <FilterSelect
          label="Rating"
          value={rating}
          onChange={(v) => {
            setRating(v);
            setPage(1);
          }}
          placeholder="Any rating"
          options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` }))}
        />
      </FilterBar>
      {isLoading ? (
        <Skeleton className="h-48" />
      ) : !data?.results.length ? (
        <Card padding="xl" className="text-center text-body-md text-on-surface-variant">
          {status === "pending" ? "No reviews waiting. New reviews show up here before they go live." : "No reviews here."}
        </Card>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {data.results.map((r) => (
            <ReviewItem key={r.id} r={r} canManage={canManage} onChanged={refresh} />
          ))}
          <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />
        </div>
      )}
    </>
  );
}

function RatingsTable() {
  const { data, isLoading } = useQuery({ queryKey: ["admin", "reviews", "stats"], queryFn: adminApi.reviewStats });
  return (
    <DataTable
      caption="Ratings by product"
      rows={data}
      loading={isLoading}
      getRowId={(r) => r.product}
      empty="No approved reviews yet."
      columns={[
        { key: "p", header: "Product", cell: (r) => r.product__name },
        {
          key: "avg",
          header: "Average",
          cell: (r) => (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <MdStar aria-hidden className="text-secondary" /> {Number(r.average).toFixed(1)}
            </span>
          ),
        },
        { key: "n", header: "Reviews", align: "right", cell: (r) => <span className="tabular-nums">{r.count}</span> },
        { key: "low", header: "1–2 stars", align: "right", cell: (r) => <span className="tabular-nums">{r.one + r.two}</span>, hideOnMobile: true },
      ]}
    />
  );
}

export function ReviewsView() {
  const [tab, setTab] = useTab(TABS, "pending");
  const pending = useQuery({ queryKey: ["admin", "reviews", { status: "pending", page_size: 1 }], queryFn: () => adminApi.reviews({ status: "pending", page_size: 1 }) });
  return (
    <RequireAccess module="reviews">
      <AdminPageHeader title="Reviews" description="New reviews wait here until someone approves them." />
      <AdminTabs<Tab>
        label="Review sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "pending", label: "Waiting", count: pending.data?.count },
          { value: "approved", label: "Live" },
          { value: "hidden", label: "Hidden" },
          { value: "ratings", label: "Ratings by product" },
        ]}
      />
      {tab === "ratings" ? <RatingsTable /> : <ReviewList key={tab} status={tab} />}
    </RequireAccess>
  );
}
