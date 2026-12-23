"use client";

import { Badge } from "@/components/ui";
import { useCan } from "@/hooks/useAdmin";
import { adminApi } from "@/services/admin";
import type { AdminFaq, Announcement, Banner, CmsPage } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { FILE_KEY, ResourceManager, type FieldDef } from "./ResourceManager";
import { ActiveBadge, AdminPageHeader, AdminTabs, DateTime, useTab } from "./ui";

const TABS = ["banners", "announcements", "pages", "faqs"] as const;
type Tab = (typeof TABS)[number];

const schedule: FieldDef[] = [
  { name: "starts_at", label: "Show from", type: "datetime", half: true, hint: "Leave empty to show now." },
  { name: "ends_at", label: "Show until", type: "datetime", half: true, hint: "Leave empty to keep showing." },
];

const announcementFields: FieldDef[] = [
  { name: "message", label: "Message", required: true, placeholder: "e.g. Free delivery in Accra this weekend" },
  { name: "link", label: "Link", placeholder: "/collections/wigs", hint: "Optional. A page on the store or a full web address." },
  ...schedule,
  { name: "position", label: "Order", type: "number", defaultValue: 0, half: true },
  { name: "is_active", label: "Show in the bar at the top of the store", type: "checkbox", defaultValue: true },
];

/** Stats are stored as [{value, label}]; staff edit them as "value | label" lines. */
const statsField: FieldDef = {
  name: "stats",
  label: "Highlights (hero only)",
  type: "textarea",
  rows: 3,
  hint: "One per line as value | label, e.g. 4.9★ | Average rating. Up to 4.",
  showIf: (v) => v.placement === "hero",
  format: (v) => ((v as Banner["stats"] | undefined) ?? []).map((s) => `${s.value} | ${s.label}`).join("\n"),
  parse: (text) =>
    text
      .split("\n")
      .map((line) => line.split("|").map((p) => p.trim()))
      .filter(([value, label]) => value && label)
      .slice(0, 4)
      .map(([value, label]) => ({ value, label })),
};

const bannerFields: FieldDef[] = [
  {
    name: "placement",
    label: "Where",
    type: "select",
    required: true,
    defaultValue: "promo",
    half: true,
    options: [
      { value: "hero", label: "Homepage hero (top)" },
      { value: "promo", label: "Homepage promo banner" },
    ],
  },
  { name: "eyebrow", label: "Small heading", placeholder: "e.g. New season", half: true },
  { name: "title", label: "Title", required: true },
  { name: "subtitle", label: "Text", type: "textarea", rows: 3 },
  { name: "image", label: "Image", type: "image", previewKey: "image_src", hint: "JPG, PNG or WebP. Wide images work best (about 1600 × 900)." },
  { name: "image_url", label: "…or image web address", type: "url", placeholder: "https://" },
  { name: "image_alt", label: "Image description", hint: "For screen readers, e.g. Model wearing a honey-blonde body-wave wig." },
  { name: "cta_label", label: "Button text", placeholder: "Shop wigs", half: true },
  { name: "cta_link", label: "Button link", placeholder: "/collections/wigs", half: true },
  { name: "secondary_label", label: "Second button text", half: true },
  { name: "secondary_link", label: "Second button link", half: true },
  statsField,
  ...schedule,
  { name: "position", label: "Order", type: "number", defaultValue: 0, half: true },
  { name: "is_active", label: "Show on the store", type: "checkbox", defaultValue: true },
];

const pageFields: FieldDef[] = [
  { name: "title", label: "Title", required: true, half: true },
  { name: "slug", label: "Web address", required: true, half: true, hint: "Lower-case words and dashes. The page lives at /pages/<this>." },
  { name: "summary", label: "Summary", hint: "One line shown under the title and in search results." },
  {
    name: "body",
    label: "Page text",
    type: "textarea",
    rows: 16,
    hint: "Markdown: ## for headings, - for lists, **bold**, [link text](/contact), and | tables |.",
  },
  { name: "position", label: "Order in footer", type: "number", defaultValue: 0, half: true },
  { name: "show_in_footer", label: "Link from the footer", type: "checkbox", defaultValue: false },
  { name: "is_published", label: "Published", type: "checkbox", defaultValue: true },
];

const faqFields: FieldDef[] = [
  { name: "question", label: "Question", required: true },
  { name: "answer", label: "Answer", type: "textarea", required: true, rows: 5 },
  { name: "category", label: "Group", placeholder: "e.g. Delivery, Wigs, Returns", half: true },
  { name: "position", label: "Order", type: "number", defaultValue: 0, half: true },
  { name: "is_published", label: "Published", type: "checkbox", defaultValue: true },
];

/** Banners upload an image, so the create/update calls send multipart when a file was chosen. */
const bannerApi = {
  list: adminApi.banners.list,
  remove: adminApi.banners.remove,
  create: ({ [FILE_KEY]: file, ...body }: Record<string, unknown>) => adminApi.saveBanner(null, body, file as File | undefined),
  update: (id: number, { [FILE_KEY]: file, ...body }: Record<string, unknown>) => adminApi.saveBanner(id, body, file as File | undefined),
};

function isDraft(text: string) {
  return text.includes("Starting draft");
}

export function ContentView() {
  const [tab, setTab] = useTab(TABS, "banners");
  const canManage = useCan("content", "manage");
  return (
    <RequireAccess module="content">
      <AdminPageHeader title="Website Content" description="The homepage hero and banners, the announcement bar, policy pages and FAQs." />
      <AdminTabs<Tab>
        label="Content sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "banners", label: "Homepage banners" },
          { value: "announcements", label: "Announcement bar" },
          { value: "pages", label: "Pages" },
          { value: "faqs", label: "FAQs" },
        ]}
      />
      {tab === "banners" && (
        <ResourceManager<Banner>
          queryKey={["admin", "banners"]}
          api={bannerApi}
          noun="banner"
          canManage={canManage}
          fields={bannerFields}
          columns={[
            {
              key: "img",
              header: <span className="sr-only">Image</span>,
              cell: (b) =>
                b.image_src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail from any host
                  <img src={b.image_src} alt="" className="h-12 w-20 rounded-sm object-cover" />
                ) : (
                  <span className="block h-12 w-20 rounded-sm bg-surface-container" />
                ),
            },
            { key: "title", header: "Banner", cell: (b) => <span>{b.title}<span className="block text-body-sm text-on-surface-variant">{b.placement === "hero" ? "Homepage hero" : "Promo banner"}</span></span> },
            { key: "when", header: "Showing", cell: (b) => <span className="text-body-sm">{b.ends_at ? <>until <DateTime value={b.ends_at} dateOnly /></> : "No end date"}</span>, hideOnMobile: true },
            { key: "status", header: "Status", cell: (b) => <ActiveBadge active={b.is_active} /> },
          ]}
        />
      )}
      {tab === "announcements" && (
        <ResourceManager<Announcement>
          queryKey={["admin", "announcements"]}
          api={adminApi.announcements}
          noun="announcement"
          canManage={canManage}
          fields={announcementFields}
          columns={[
            { key: "msg", header: "Message", cell: (a) => <span>{a.message}{a.link && <span className="block text-body-sm text-on-surface-variant">{a.link}</span>}</span> },
            { key: "until", header: "Until", cell: (a) => (a.ends_at ? <DateTime value={a.ends_at} dateOnly /> : "No end"), hideOnMobile: true },
            { key: "status", header: "Status", cell: (a) => <ActiveBadge active={a.is_active} /> },
          ]}
        />
      )}
      {tab === "pages" && (
        <ResourceManager<CmsPage>
          queryKey={["admin", "pages"]}
          api={adminApi.pages}
          noun="page"
          canManage={canManage}
          fields={pageFields}
          columns={[
            {
              key: "title",
              header: "Page",
              cell: (p) => (
                <span>
                  {p.title}
                  <a href={`/pages/${p.slug}`} target="_blank" rel="noreferrer" className="block text-body-sm text-on-surface-variant underline">
                    /pages/{p.slug}
                  </a>
                </span>
              ),
            },
            { key: "updated", header: "Updated", cell: (p) => <DateTime value={p.updated_at} dateOnly />, hideOnMobile: true },
            {
              key: "status",
              header: "Status",
              cell: (p) => (
                <span className="flex flex-wrap gap-1">
                  {p.is_published ? <Badge tone="success">Published</Badge> : <Badge tone="muted">Hidden</Badge>}
                  {isDraft(p.body) && <Badge tone="warning">Draft text: review</Badge>}
                </span>
              ),
            },
          ]}
        />
      )}
      {tab === "faqs" && (
        <ResourceManager<AdminFaq>
          queryKey={["admin", "faqs"]}
          api={adminApi.faqs}
          noun="FAQ"
          canManage={canManage}
          fields={faqFields}
          columns={[
            { key: "q", header: "Question", cell: (f) => <span>{f.question}<span className="block max-w-xl truncate text-body-sm text-on-surface-variant">{f.answer}</span></span> },
            { key: "cat", header: "Group", cell: (f) => f.category || "General", hideOnMobile: true },
            { key: "status", header: "Status", cell: (f) => <ActiveBadge active={f.is_published} /> },
          ]}
        />
      )}
    </RequireAccess>
  );
}
