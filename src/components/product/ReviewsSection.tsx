"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik, useField } from "formik";
import { useState } from "react";
import { MdStar } from "react-icons/md";
import { FormStatus, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Button, Card, Rating, SectionHeader } from "@/components/ui";
import { useReviews } from "@/hooks/useCatalog";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { reviewSchema, type ReviewValues } from "@/lib/validation";
import { createReview, getReviewSummary } from "@/services/catalog";
import { useAppSelector } from "@/store/hooks";
import { selectUser } from "@/store/slices/authSlice";
import type { Product } from "@/types";
import { ReviewCard } from "./cards";

/** Star picker bound to a Formik number field. */
function StarInput({ name }: { name: string }) {
  const [field, meta, helpers] = useField<number>(name);
  const [hover, setHover] = useState(0);
  const shown = hover || field.value;
  return (
    <fieldset>
      <legend className="mb-gutter-xs text-label-md">Your rating</legend>
      <div role="radiogroup" aria-label="Rating" className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={field.value === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => helpers.setValue(n)}
            className="text-[32px] text-accent cursor-pointer"
          >
            <MdStar aria-hidden className={cn(n > shown && "opacity-25")} />
          </button>
        ))}
      </div>
      {meta.touched && meta.error && <p className="mt-1 text-body-sm text-error">{meta.error}</p>}
    </fieldset>
  );
}

function ReviewForm({ product, onDone }: { product: Product; onDone: (message: string) => void }) {
  const queryClient = useQueryClient();
  return (
    <Formik<ReviewValues>
      initialValues={{ rating: 0, body: "", variant: "" }}
      validationSchema={reviewSchema}
      onSubmit={async (v, { setStatus }) => {
        try {
          const res = await createReview({ product: product.slug, rating: v.rating, body: v.body, variant: v.variant });
          queryClient.invalidateQueries({ queryKey: ["reviews"] });
          onDone(res.detail);
        } catch (e) {
          setStatus({ error: apiErrorMessage(e, "We couldn't save your review.") });
        }
      }}
    >
      <Form noValidate className="flex flex-col gap-gutter-md">
        <FormStatus />
        <StarInput name="rating" />
        <TextAreaField name="body" label="Your review" rows={4} placeholder="How does it look, fit and feel?" />
        <TextField name="variant" label="What you bought (optional)" placeholder={'e.g. 22" · Medium cap'} />
        <SubmitButton className="self-start">Submit review</SubmitButton>
      </Form>
    </Formik>
  );
}

export function ReviewsSection({ product }: { product: Product }) {
  const user = useAppSelector(selectUser);
  const { data: reviews } = useReviews(product.slug);
  const summary = useQuery({ queryKey: ["reviews", "summary", product.slug], queryFn: () => getReviewSummary(product.slug) });
  const [writing, setWriting] = useState(false);
  const [thanks, setThanks] = useState<string | null>(null);
  const s = summary.data;

  return (
    <section className="pt-section">
      <SectionHeader
        title="Customer Reviews"
        description={s?.count ? `${s.average} out of 5 from ${s.count} review${s.count === 1 ? "" : "s"}` : "No reviews yet. Be the first to share yours."}
        action={
          !writing &&
          !thanks &&
          (user ? (
            <Button variant="secondary" size="sm" onClick={() => setWriting(true)}>
              Write a review
            </Button>
          ) : (
            <Button variant="secondary" size="sm" href={`/login?next=/products/${product.slug}`}>
              Sign in to review
            </Button>
          ))
        }
      />
      <div className="grid grid-cols-1 gap-gutter-xl lg:grid-cols-12">
        {s && s.count > 0 && (
          <Card padding="lg" className="flex flex-col gap-gutter-sm self-start lg:col-span-3">
            <div className="flex items-center gap-gutter-sm">
              <span className="text-[32px] font-semibold">{s.average}</span>
              <Rating value={s.average ?? 0} variant="full" />
            </div>
            <ul className="flex flex-col gap-1" aria-label="Ratings breakdown">
              {(["5", "4", "3", "2", "1"] as const).map((star) => (
                <li key={star} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-gutter-xs text-body-sm">
                  <span>{star} ★</span>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-container-highest">
                    <span className="block h-full rounded-full bg-chart" style={{ width: `${(s.distribution[star] / s.count) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-on-surface-variant">{s.distribution[star]}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <div className={cn("flex flex-col gap-gutter-lg", s && s.count > 0 ? "lg:col-span-9" : "lg:col-span-12")}>
          {writing && (
            <Card padding="xl">
              <ReviewForm
                product={product}
                onDone={(m) => {
                  setWriting(false);
                  setThanks(m);
                }}
              />
            </Card>
          )}
          {thanks && (
            <p role="status" className="rounded-sm bg-surface-container-low px-3 py-2 text-body-md">
              {thanks}
            </p>
          )}
          {reviews?.length ? (
            <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
