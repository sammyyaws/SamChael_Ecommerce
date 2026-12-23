"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import * as Yup from "yup";
import { FormStatus, SubmitButton } from "@/components/forms";
import { Card, Skeleton } from "@/components/ui";
import { useCan } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import { RequireAccess } from "./AdminShell";
import { defaultBody, FieldFromDef, FILE_KEY, type FieldDef } from "./ResourceManager";
import { AdminPageHeader, Panel } from "./ui";

const SECTIONS: { title: string; description?: string; fields: FieldDef[] }[] = [
  {
    title: "Store details",
    description: "Shown in the footer, on the Contact page and in emails.",
    fields: [
      { name: "store_name", label: "Store name", required: true, half: true },
      { name: "tagline", label: "Tagline", half: true },
      { name: "logo", label: "Logo", type: "image", previewKey: "logo_src", hint: "Used in emails. PNG with a transparent background works best." },
      { name: "contact_email", label: "Contact email", type: "email", half: true },
      { name: "contact_phone", label: "Phone", half: true },
      { name: "whatsapp", label: "WhatsApp", half: true, hint: "With country code, e.g. +233 20 000 0000." },
      { name: "address", label: "Address", half: true },
      { name: "operating_hours", label: "Opening hours", type: "textarea", rows: 3, placeholder: "Mon–Fri: 9am–6pm\nSat: 10am–4pm" },
    ],
  },
  {
    title: "Money",
    description: "Currency must match the storefront's NEXT_PUBLIC_CURRENCY setting.",
    fields: [
      {
        name: "currency",
        label: "Currency",
        type: "select",
        required: true,
        half: true,
        options: [
          { value: "GHS", label: "Ghana cedi (GH₵)" },
          { value: "USD", label: "US dollar ($)" },
          { value: "NGN", label: "Nigerian naira (₦)" },
          { value: "KES", label: "Kenyan shilling (KSh)" },
          { value: "ZAR", label: "South African rand (R)" },
        ],
      },
      { name: "tax_rate", label: "Tax rate", type: "money", required: true, half: true, hint: "As a fraction: 0.08 means 8%. Use 0 for no tax." },
      { name: "tax_label", label: "Tax name", half: true, placeholder: "e.g. VAT" },
      { name: "free_shipping_threshold", label: "Free delivery over", type: "money", half: true, hint: "Leave empty for no store-wide free delivery. Zones can set their own." },
    ],
  },
  {
    title: "Checkout options",
    fields: [
      { name: "allow_card", label: "Card (through Paystack)", type: "checkbox" },
      { name: "allow_momo", label: "Mobile Money (through Paystack)", type: "checkbox" },
      { name: "allow_cash_on_delivery", label: "Cash on delivery", type: "checkbox" },
      { name: "allow_pickup", label: "Store pickup", type: "checkbox" },
      { name: "allow_cash_on_pickup", label: "Pay at pickup", type: "checkbox", showIf: (v) => !!v.allow_pickup },
      { name: "unpaid_order_hours", label: "Release unpaid online orders after (hours)", type: "number", required: true, half: true, hint: "Stock held for a card or MoMo order goes back on sale after this." },
    ],
  },
  {
    title: "Staff alerts",
    description: "Alerts always appear in the dashboard bell. These control the emails.",
    fields: [
      { name: "staff_alert_emails", label: "Send alerts to", placeholder: "orders@samchael.com, owner@samchael.com", hint: "Separate emails with commas." },
      { name: "alert_new_orders", label: "New orders", type: "checkbox", half: true },
      { name: "alert_payments", label: "Payments and failed payments", type: "checkbox", half: true },
      { name: "alert_low_stock", label: "Low and out-of-stock items", type: "checkbox", half: true },
      { name: "alert_cancellations", label: "Cancellations", type: "checkbox", half: true },
      { name: "alert_support", label: "New support messages", type: "checkbox", half: true },
    ],
  },
  {
    title: "Customer messages",
    fields: [
      { name: "customer_order_emails", label: "Email customers when an order is placed, paid or changes", type: "checkbox" },
      { name: "customer_order_sms", label: "Also text customers (needs an SMS provider connected)", type: "checkbox" },
      { name: "sms_sender_id", label: "SMS sender name", half: true, hint: "Up to 11 letters, e.g. SamChael.", showIf: (v) => !!v.customer_order_sms },
    ],
  },
  {
    title: "Security",
    fields: [{ name: "staff_session_hours", label: "Sign staff out after (hours)", type: "number", required: true, half: true }],
  },
];
const ALL_FIELDS = SECTIONS.flatMap((s) => s.fields);

export function SettingsView() {
  const queryClient = useQueryClient();
  const canManage = useCan("settings", "manage");
  const { data, isLoading, error } = useQuery({ queryKey: ["admin", "settings"], queryFn: adminApi.settings });

  return (
    <RequireAccess module="settings">
      <AdminPageHeader title="Store Settings" description="Contact details, currency and tax, payment options, and alerts." />
      {isLoading ? (
        <Skeleton className="h-96" />
      ) : !data ? (
        <Card padding="xl">{apiErrorMessage(error)}</Card>
      ) : (
        <Formik
          initialValues={Object.fromEntries(
            ALL_FIELDS.map((f) => [f.name, f.type === "image" ? null : f.type === "checkbox" ? !!data[f.name] : data[f.name] === null || data[f.name] === undefined ? "" : String(data[f.name])]),
          )}
          validationSchema={Yup.object({
            store_name: Yup.string().trim().required("Add the store name"),
            contact_email: Yup.string().email("Enter a valid email"),
            tax_rate: Yup.number().typeError("Enter a number like 0.08").min(0).max(1, "Use a fraction: 0.08 means 8%").required("Enter 0 for no tax"),
            unpaid_order_hours: Yup.number().typeError("Enter hours").integer().min(1).required(),
            staff_session_hours: Yup.number().typeError("Enter hours").integer().min(1).required(),
            sms_sender_id: Yup.string().max(11, "11 letters at most"),
          })}
          onSubmit={async (values, { setStatus, setFieldValue }) => {
            try {
              const { [FILE_KEY]: logo, ...body } = defaultBody(ALL_FIELDS, values);
              const saved = await adminApi.saveSettings(body, logo as File | undefined);
              queryClient.setQueryData(["admin", "settings"], saved);
              queryClient.invalidateQueries({ queryKey: ["store"] });
              setFieldValue("logo", null);
              setStatus({ success: "Settings saved." });
            } catch (e) {
              setStatus({ error: apiErrorMessage(e, "Couldn't save the settings.") });
            }
          }}
        >
          {({ values }) => (
            <Form noValidate className="flex flex-col gap-gutter-lg">
              <fieldset disabled={!canManage} className="flex flex-col gap-gutter-lg">
                {SECTIONS.map((section) => (
                  <Panel key={section.title} title={section.title}>
                    {section.description && <p className="mb-gutter-md text-body-sm text-on-surface-variant">{section.description}</p>}
                    <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                      {section.fields
                        .filter((f) => !f.showIf || f.showIf(values))
                        .map((f) => (
                          <FieldFromDef key={f.name} f={f} item={data} />
                        ))}
                    </div>
                  </Panel>
                ))}
              </fieldset>
              {canManage && (
                <div className="sticky bottom-0 -mx-gutter-md flex flex-col gap-gutter-sm border-t border-outline-variant bg-surface/95 px-gutter-md py-gutter-md backdrop-blur md:-mx-gutter-xl md:px-gutter-xl">
                  <FormStatus />
                  <SubmitButton className="self-start">Save settings</SubmitButton>
                </div>
              )}
            </Form>
          )}
        </Formik>
      )}
    </RequireAccess>
  );
}
