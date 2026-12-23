"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import { useState } from "react";
import * as Yup from "yup";
import { FormStatus, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Badge, Button } from "@/components/ui";
import { useCan } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { Campaign, PromoCode } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { ResourceManager, type FieldDef } from "./ResourceManager";
import { ActiveBadge, AdminPageHeader, AdminTabs, DateTime, Modal, Panel, useTab } from "./ui";

const TABS = ["codes", "campaigns", "emails"] as const;
type Tab = (typeof TABS)[number];

const STATUS_TONES: Record<string, "success" | "muted" | "warning" | "neutral"> = { active: "success", scheduled: "warning", expired: "muted", used_up: "muted", inactive: "neutral" };

function Codes({ canManage }: { canManage: boolean }) {
  const campaigns = useQuery({ queryKey: ["admin", "campaigns"], queryFn: adminApi.campaigns.list });
  const categories = useQuery({ queryKey: ["admin", "categories", {}], queryFn: () => adminApi.categories() });
  const products = useQuery({ queryKey: ["admin", "products", "all"], queryFn: () => adminApi.products({ page_size: 200, status: "published" }) });
  const fields: FieldDef[] = [
    { name: "code", label: "Code", required: true, placeholder: "e.g. WELCOME10", half: true, hint: "Customers can type it in any case." },
    { name: "campaign", label: "Campaign", type: "select", half: true, options: (campaigns.data ?? []).map((c) => ({ value: String(c.id), label: c.name })) },
    { name: "description", label: "Internal note", placeholder: "What it's for" },
    {
      name: "discount_type",
      label: "Discount",
      type: "select",
      required: true,
      half: true,
      defaultValue: "percent",
      options: [
        { value: "percent", label: "Percentage off" },
        { value: "fixed", label: "Fixed amount off" },
      ],
    },
    { name: "percent_off", label: "Percent off", type: "number", half: true, showIf: (v) => v.discount_type === "percent", hint: "1 to 90" },
    { name: "max_discount", label: "Maximum discount", type: "money", half: true, showIf: (v) => v.discount_type === "percent", hint: "Optional cap" },
    { name: "amount_off", label: "Amount off", type: "money", half: true, showIf: (v) => v.discount_type === "fixed" },
    { name: "min_subtotal", label: "Minimum spend", type: "money", required: true, defaultValue: "0", half: true },
    { name: "max_uses", label: "Total uses allowed", type: "number", half: true, hint: "Leave empty for unlimited." },
    { name: "starts_at", label: "Starts", type: "datetime", half: true },
    { name: "ends_at", label: "Ends", type: "datetime", half: true },
    { name: "categories", label: "Only for these categories", type: "multiselect", hint: "Leave all unticked to apply to everything.", options: (categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name })) },
    { name: "products", label: "Only for these products", type: "multiselect", options: (products.data?.results ?? []).map((p) => ({ value: String(p.id), label: p.name })) },
    { name: "is_active", label: "Code can be used", type: "checkbox", defaultValue: true },
  ];
  return (
    <ResourceManager<PromoCode>
      queryKey={["admin", "promo-codes"]}
      api={adminApi.promoCodes}
      noun="promo code"
      canManage={canManage}
      fields={fields}
      schema={Yup.object({
        percent_off: Yup.mixed().when("discount_type", {
          is: "percent",
          then: () => Yup.number().typeError("Enter a percentage").min(1, "At least 1%").max(90, "At most 90%").required("Enter a percentage"),
        }),
        amount_off: Yup.mixed().when("discount_type", {
          is: "fixed",
          then: () => Yup.number().typeError("Enter an amount").positive("Enter more than 0").required("Enter an amount"),
        }),
      })}
      columns={[
        { key: "code", header: "Code", cell: (c) => <span><span className="font-mono font-semibold">{c.code}</span>{c.campaign_name && <span className="block text-body-sm text-on-surface-variant">{c.campaign_name}</span>}</span> },
        { key: "offer", header: "Offer", cell: (c) => c.summary },
        { key: "uses", header: "Used", align: "right", cell: (c) => <span className="tabular-nums">{c.times_used}{c.max_uses ? ` / ${c.max_uses}` : ""}</span> },
        { key: "ends", header: "Ends", cell: (c) => (c.ends_at ? <DateTime value={c.ends_at} dateOnly /> : "No end"), hideOnMobile: true },
        { key: "status", header: "Status", cell: (c) => <Badge tone={STATUS_TONES[c.status] ?? "neutral"}>{c.status.replace("_", " ")}</Badge> },
      ]}
    />
  );
}

const campaignFields: FieldDef[] = [
  { name: "name", label: "Campaign name", required: true, placeholder: "e.g. Christmas 2026" },
  { name: "description", label: "Description", type: "textarea" },
  { name: "starts_at", label: "Starts", type: "datetime", half: true },
  { name: "ends_at", label: "Ends", type: "datetime", half: true },
  { name: "is_active", label: "Campaign is on", type: "checkbox", defaultValue: true },
];

function Emails({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["admin", "broadcasts"], queryFn: adminApi.broadcasts });
  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <p className="text-body-md text-on-surface-variant">Emails go to newsletter subscribers. Each one includes an unsubscribe link.</p>
        {canManage && (
          <Button size="sm" onClick={() => setOpen(true)}>
            New email
          </Button>
        )}
      </div>
      <DataTable
        caption="Sent emails"
        rows={data}
        loading={isLoading}
        getRowId={(b) => b.id}
        empty="No promotional emails sent yet."
        columns={[
          { key: "subject", header: "Subject", cell: (b) => <span>{b.subject}<span className="block max-w-lg truncate text-body-sm text-on-surface-variant">{b.body}</span></span> },
          { key: "to", header: "Sent to", align: "right", cell: (b) => <span className="tabular-nums">{b.recipients}</span> },
          { key: "by", header: "By", cell: (b) => b.sent_by_email ?? "—", hideOnMobile: true },
          { key: "at", header: "Sent", cell: (b) => <DateTime value={b.sent_at} /> },
        ]}
      />
      <Modal open={open} onClose={() => setOpen(false)} title="Email subscribers" size="lg">
        <Formik
          initialValues={{ subject: "", body: "" }}
          validationSchema={Yup.object({ subject: Yup.string().trim().required("Add a subject").max(150), body: Yup.string().trim().required("Write the email") })}
          onSubmit={async (values, { setStatus }) => {
            try {
              await adminApi.sendBroadcast(values);
              queryClient.invalidateQueries({ queryKey: ["admin", "broadcasts"] });
              setOpen(false);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <TextField name="subject" label="Subject" />
            <TextAreaField name="body" label="Message" rows={10} placeholder="Plain text. Mention the promo code and when it ends." />
            <p className="text-body-sm text-on-surface-variant">This sends straight away and can&apos;t be undone.</p>
            <SubmitButton className="self-start">Send to subscribers</SubmitButton>
          </Form>
        </Formik>
      </Modal>
    </div>
  );
}

export function PromotionsView() {
  const [tab, setTab] = useTab(TABS, "codes");
  const canManage = useCan("promotions", "manage");
  return (
    <RequireAccess module="promotions">
      <AdminPageHeader title="Promotions" description="Promo codes, the campaigns they belong to, and emails to subscribers." />
      <AdminTabs<Tab>
        label="Promotion sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "codes", label: "Promo codes" },
          { value: "campaigns", label: "Campaigns" },
          { value: "emails", label: "Subscriber emails" },
        ]}
      />
      {tab === "codes" && <Codes canManage={canManage} />}
      {tab === "campaigns" && (
        <ResourceManager<Campaign>
          queryKey={["admin", "campaigns"]}
          api={adminApi.campaigns}
          noun="campaign"
          canManage={canManage}
          fields={campaignFields}
          columns={[
            { key: "name", header: "Campaign", cell: (c) => <span>{c.name}{c.description && <span className="block max-w-md truncate text-body-sm text-on-surface-variant">{c.description}</span>}</span> },
            { key: "when", header: "Runs", cell: (c) => <span className="text-body-sm">{c.starts_at ? <DateTime value={c.starts_at} dateOnly /> : "Now"} – {c.ends_at ? <DateTime value={c.ends_at} dateOnly /> : "no end"}</span>, hideOnMobile: true },
            { key: "codes", header: "Codes", align: "right", cell: (c) => <span className="tabular-nums">{c.code_count}</span> },
            { key: "uses", header: "Uses", align: "right", cell: (c) => <span className="tabular-nums">{c.uses}</span> },
            { key: "status", header: "Status", cell: (c) => (c.running ? <Badge tone="success">Running</Badge> : <ActiveBadge active={false} />) },
          ]}
        />
      )}
      {tab === "emails" && (
        <Panel>
          <Emails canManage={canManage} />
        </Panel>
      )}
    </RequireAccess>
  );
}
