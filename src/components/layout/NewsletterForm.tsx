"use client";

import { Form, Formik } from "formik";
import { TextField, SubmitButton } from "@/components/forms";
import { apiErrorMessage } from "@/lib/api";
import { subscribe } from "@/services/orders";
import { newsletterSchema, type NewsletterValues } from "@/lib/validation";

export function NewsletterForm() {
  return (
    <Formik<NewsletterValues>
      initialValues={{ email: "" }}
      validationSchema={newsletterSchema}
      onSubmit={async ({ email }, { resetForm, setStatus }) => {
        try {
          const { detail } = await subscribe(email);
          resetForm();
          setStatus(detail);
        } catch (e) {
          setStatus(apiErrorMessage(e));
        }
      }}
    >
      {({ status }) => (
        <Form noValidate className="mt-gutter-xs flex flex-col gap-gutter-xs">
          <div className="flex items-start gap-gutter-xs">
            <TextField
              name="email"
              type="email"
              placeholder="you@example.com"
              aria-label="Newsletter email"
              wrapperClassName="flex-1 [&_p]:text-secondary-container"
              className="border-on-primary-container bg-primary-container py-2 text-body-sm text-on-primary placeholder:text-on-primary-container"
            />
            <SubmitButton variant="accent" size="md">
              Join
            </SubmitButton>
          </div>
          {status && <p className="text-body-sm text-secondary-container">{status}</p>}
        </Form>
      )}
    </Formik>
  );
}
