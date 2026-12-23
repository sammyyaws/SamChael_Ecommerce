"use client";

import { useState } from "react";
import { MdExpandMore, MdOutlineEmail, MdOutlinePhone, MdWhatsapp } from "react-icons/md";
import { Markdown } from "@/components/content/Markdown";
import { AppForm, FormStatus, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Button, Card, Container, SectionHeader, Skeleton } from "@/components/ui";
import { useFaqs, usePage } from "@/hooks/useContent";
import { useStoreInfo } from "@/hooks/useStore";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { contactSchema, type ContactFormValues } from "@/lib/validation";
import { sendContactMessage } from "@/services/content";
import { useAppSelector } from "@/store/hooks";
import { selectUser } from "@/store/slices/authSlice";

/** A page whose text is edited in the dashboard (Website Content → Pages). */
export function ContentPageView({ slug, eyebrow }: { slug: string; eyebrow?: string }) {
  const { data: page, isLoading } = usePage(slug);
  return (
    <Container className="flex flex-col gap-gutter-xl py-section">
      {isLoading ? (
        <>
          <Skeleton className="h-12 w-2/3 max-w-xl" />
          <Skeleton className="h-64 max-w-prose" />
        </>
      ) : !page ? (
        <Card padding="xl">
          <h1 className="font-display text-headline-md">Page not found</h1>
          <Button href="/" className="mt-gutter-md">
            Back to the store
          </Button>
        </Card>
      ) : (
        <>
          <SectionHeader as="h1" eyebrow={eyebrow} title={page.title} description={page.summary || undefined} />
          <Markdown>{page.body}</Markdown>
          <p className="text-body-sm text-on-surface-variant">Last updated {new Date(page.updatedAt).toLocaleDateString(undefined, { dateStyle: "long" })}</p>
        </>
      )}
    </Container>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-outline-variant">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-gutter-md py-gutter-md text-left text-title-md cursor-pointer">
        {question}
        <MdExpandMore aria-hidden className={cn("shrink-0 text-title-lg transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="pb-gutter-md">
          <Markdown className="text-body-md">{answer}</Markdown>
        </div>
      )}
    </div>
  );
}

export function FaqView() {
  const { data, isLoading } = useFaqs();
  const groups = (data ?? []).reduce<Record<string, typeof data>>((acc, f) => {
    (acc[f.category || "General"] ??= []).push(f);
    return acc;
  }, {});
  return (
    <Container className="flex flex-col gap-gutter-xl py-section">
      <SectionHeader as="h1" eyebrow="Help" title="Frequently Asked Questions" description="Can't find your answer? Send us a message on the Contact page." />
      {isLoading && <Skeleton className="h-64 max-w-3xl" />}
      <div className="flex max-w-3xl flex-col gap-gutter-xl">
        {Object.entries(groups).map(([category, items]) => (
          <section key={category}>
            <h2 className="mb-gutter-xs text-label-md uppercase tracking-wider text-secondary">{category}</h2>
            {items!.map((f) => (
              <FaqItem key={f.id} question={f.question} answer={f.answer} />
            ))}
          </section>
        ))}
        {!isLoading && !data?.length && <p className="text-body-md text-on-surface-variant">No questions here yet.</p>}
      </div>
      <Button href="/contact" variant="outline" className="self-start">
        Contact us
      </Button>
    </Container>
  );
}

const CATEGORIES = [
  { value: "order", label: "An order" },
  { value: "delivery", label: "Delivery or pickup" },
  { value: "return", label: "Return or refund" },
  { value: "product", label: "A product" },
  { value: "complaint", label: "A complaint" },
  { value: "other", label: "Something else" },
];

export function ContactView() {
  const store = useStoreInfo().data;
  const user = useAppSelector(selectUser);
  const [sent, setSent] = useState<string | null>(null);
  const c = store?.contact;
  const whatsapp = c?.whatsapp?.replace(/[^\d]/g, "");
  return (
    <Container className="grid grid-cols-1 gap-gutter-xl py-section lg:grid-cols-12">
      <div className="flex flex-col gap-gutter-lg lg:col-span-5">
        <SectionHeader as="h1" eyebrow="Concierge" title="Contact Us" description="Questions about an order, sizing or a piece you love? We're happy to help." />
        <ul className="flex flex-col gap-gutter-sm text-body-md">
          {whatsapp && (
            <li>
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-gutter-sm underline underline-offset-4">
                <MdWhatsapp aria-hidden className="text-title-lg text-success" /> WhatsApp {c?.whatsapp}
              </a>
            </li>
          )}
          {c?.phone && (
            <li>
              <a href={`tel:${c.phone}`} className="inline-flex items-center gap-gutter-sm underline underline-offset-4">
                <MdOutlinePhone aria-hidden className="text-title-lg" /> {c.phone}
              </a>
            </li>
          )}
          {c?.email && (
            <li>
              <a href={`mailto:${c.email}`} className="inline-flex items-center gap-gutter-sm underline underline-offset-4">
                <MdOutlineEmail aria-hidden className="text-title-lg" /> {c.email}
              </a>
            </li>
          )}
        </ul>
        {(c?.address || c?.hours) && (
          <Card tone="low" padding="lg" className="flex flex-col gap-1 text-body-md">
            {c.address && <p>{c.address}</p>}
            {c.hours && <p className="whitespace-pre-line text-on-surface-variant">{c.hours}</p>}
          </Card>
        )}
      </div>
      <Card padding="xl" className="lg:col-span-7">
        {sent ? (
          <div className="flex flex-col items-start gap-gutter-md">
            <h2 className="font-display text-headline-sm">Message sent</h2>
            <p className="text-body-md">Thanks! We&apos;ve emailed you a copy. Your reference is <strong className="font-mono">{sent}</strong>.</p>
            <Button variant="outline" onClick={() => setSent(null)}>
              Send another message
            </Button>
          </div>
        ) : (
          <AppForm<ContactFormValues>
            initialValues={{ name: user?.fullName ?? "", email: user?.email ?? "", phone: "", orderReference: "", category: "order", subject: "", message: "" }}
            enableReinitialize
            validationSchema={contactSchema}
            onSubmit={async (v, { setStatus }) => {
              setStatus(undefined);
              try {
                setSent((await sendContactMessage(v)).reference);
              } catch (e) {
                setStatus({ error: apiErrorMessage(e, "We couldn't send your message. Please try again.") });
              }
            }}
          >
            <FormStatus />
            <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
              <TextField name="name" label="Your name" autoComplete="name" />
              <TextField name="email" type="email" label="Email" autoComplete="email" />
              <TextField name="phone" type="tel" label="Phone (optional)" autoComplete="tel" />
              <TextField name="orderReference" label="Order reference (optional)" placeholder="SC-XXXXXXXX" mono />
            </div>
            <SelectField name="category" label="What's it about?" options={CATEGORIES} />
            <TextField name="subject" label="Subject" />
            <TextAreaField name="message" label="Message" rows={6} />
            <SubmitButton className="self-start">Send message</SubmitButton>
          </AppForm>
        )}
      </Card>
    </Container>
  );
}
