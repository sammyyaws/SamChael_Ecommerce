"use client";

import Link from "next/link";
import { useState } from "react";
import { MdCalendarMonth, MdCreditCard, MdSmartphone } from "react-icons/md";
import { Button, Card, Container } from "@/components/ui";
import { AppForm, CheckboxField, FormStatus, RadioCardGroup, SubmitButton, TextField } from "@/components/forms";
import { FreeShippingProgress, OrderSummary } from "@/components/cart";
import { mockDelay } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import { checkoutSchema, type CheckoutValues } from "@/lib/validation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectUser } from "@/store/slices/authSlice";
import { clearCart, selectCartItems, selectCartTotals } from "@/store/slices/cartSlice";
import type { ReactNode } from "react";

/** Numbered checkout step card. */
export function FormSection({ step, title, action, children }: { step: number; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" padding="xl">
      <div className="mb-gutter-lg flex flex-col gap-gutter-xs sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-headline-sm md:text-headline-md">
          {step}. {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

const paymentOptions = [
  { value: "card", label: "Card", icon: <MdCreditCard /> },
  { value: "momo", label: "Mobile Money", icon: <MdSmartphone /> },
  { value: "bnpl", label: "Pay in 4 (BNPL)", icon: <MdCalendarMonth /> },
];

export function CheckoutView() {
  const dispatch = useAppDispatch();
  const items = useAppSelector(selectCartItems);
  const totals = useAppSelector(selectCartTotals);
  const user = useAppSelector(selectUser);
  const [orderRef, setOrderRef] = useState<string | null>(null);

  if (orderRef) {
    return (
      <Container className="flex justify-center py-section">
        <Card padding="xl" className="flex max-w-md flex-col items-center gap-gutter-md text-center">
          <h1 className="font-display text-display-sm">Thank you</h1>
          <p className="text-body-md text-on-surface-variant">
            Your order <strong className="font-mono">{orderRef}</strong> is confirmed. We’ve emailed your receipt and tracking details.
          </p>
          <Button href="/">Continue Shopping</Button>
        </Card>
      </Container>
    );
  }

  const initialValues: CheckoutValues = {
    email: user?.email ?? "",
    guestCheckout: !user,
    firstName: "",
    lastName: "",
    street: "",
    city: "",
    postalCode: "",
    phone: "",
    paymentMethod: "card",
  };

  return (
    <Container className="py-section">
      <div className="mb-gutter-xl">
        <FreeShippingProgress subtotal={totals.subtotal - totals.discount} />
      </div>

      <AppForm<CheckoutValues>
        initialValues={initialValues}
        validationSchema={checkoutSchema}
        onSubmit={async (_values, { setStatus }) => {
          if (!items.length) {
            setStatus({ error: "Your bag is empty." });
            return;
          }
          // TODO: POST /api/orders/ then redirect to the payment provider.
          await mockDelay(800);
          setOrderRef(`SC-${Date.now().toString(36).toUpperCase()}`);
          dispatch(clearCart());
        }}
        className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12"
      >
        <div className="flex flex-col gap-gutter-xl lg:col-span-7">
          <FormSection
            step={1}
            title="Contact"
            action={
              !user && (
                <Link href="/login?next=/checkout" className="text-label-md text-secondary underline underline-offset-4">
                  Sign in for faster checkout
                </Link>
              )
            }
          >
            <div className="flex flex-col gap-gutter-md">
              <TextField name="email" type="email" label="Email address (for tracking & receipt)" autoComplete="email" />
              <TextField name="phone" type="tel" label="Phone number (for delivery updates)" autoComplete="tel" />
              {!user && (
                <CheckboxField name="guestCheckout" label="Check out as guest — you can save your details after placing your order." />
              )}
            </div>
          </FormSection>

          <FormSection step={2} title="Shipping Address">
            <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
              <TextField name="firstName" label="First name" autoComplete="given-name" />
              <TextField name="lastName" label="Last name" autoComplete="family-name" />
              <TextField name="street" label="Street address" autoComplete="street-address" wrapperClassName="sm:col-span-2" />
              <TextField name="city" label="City" autoComplete="address-level2" />
              <TextField name="postalCode" label="Postal code" autoComplete="postal-code" />
            </div>
            <div className="mt-gutter-md flex flex-col gap-1 border-t border-outline-variant pt-gutter-md sm:flex-row sm:items-center sm:justify-between">
              <span className="text-body-sm text-on-surface-variant">Estimated Express Delivery:</span>
              <span className="font-mono text-mono-md">2–3 Business Days</span>
            </div>
          </FormSection>

          <FormSection step={3} title="Payment Method">
            <RadioCardGroup name="paymentMethod" options={paymentOptions} columns={3} />
            <p className="mt-gutter-md text-body-sm text-on-surface-variant">
              You’ll enter payment details on the secure payment page after placing your order. Card numbers never touch our servers.
            </p>
          </FormSection>
        </div>

        <div className="lg:sticky lg:top-8 lg:col-span-5">
          <OrderSummary items={items} totals={totals}>
            <FormStatus />
            <SubmitButton size="lg" fullWidth disabled={!items.length} className="py-4">
              Complete Order — {formatPrice(totals.total)}
            </SubmitButton>
            <p className="text-center text-body-sm text-on-surface-variant">
              30-day returns on unworn jewelry, bags, and wigs with intact lace.
            </p>
          </OrderSummary>
        </div>
      </AppForm>
    </Container>
  );
}
