"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Form, Formik, useFormikContext } from "formik";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MdCreditCard, MdOutlineLocalShipping, MdOutlinePayments, MdOutlineStorefront, MdSmartphone } from "react-icons/md";
import { CheckboxField, FormStatus, RadioCardGroup, SubmitButton, TextField } from "@/components/forms";
import { FreeShippingProgress, OrderSummary } from "@/components/cart";
import { Button, Card, Container, Skeleton } from "@/components/ui";
import { useDebounced } from "@/hooks/useDebounced";
import { useStoreInfo } from "@/hooks/useStore";
import { apiErrorMessage, USE_MOCKS } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import { checkoutSchema, type CheckoutValues } from "@/lib/validation";
import { createOrder, payOrder, quoteOrder } from "@/services/orders";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectUser } from "@/store/slices/authSlice";
import { clearCart, selectCartItems, selectCartTotals } from "@/store/slices/cartSlice";
import type { Order, StoreInfo } from "@/types";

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

const CHECKOUT_FORM_ID = "checkout-form";

function paymentOptions(store: StoreInfo | undefined, pickup: boolean) {
  const m = store?.paymentMethods;
  return [
    m?.momo && { value: "momo", label: "Mobile Money", icon: <MdSmartphone />, description: "MTN, Telecel, AirtelTigo" },
    m?.card && { value: "card", label: "Card", icon: <MdCreditCard />, description: "Visa, Mastercard" },
    !pickup && m?.cashOnDelivery && { value: "cash_delivery", label: "Cash on delivery", icon: <MdOutlinePayments />, description: "Pay the rider" },
    pickup && m?.cashOnPickup && { value: "cash_pickup", label: "Pay at pickup", icon: <MdOutlinePayments />, description: "Cash or MoMo in store" },
  ].filter(Boolean) as { value: string; label: string; icon: ReactNode; description: string }[];
}

/** Keeps the chosen payment method valid when the shopper switches between delivery and pickup. */
function PaymentSection({ store }: { store: StoreInfo | undefined }) {
  const { values, setFieldValue } = useFormikContext<CheckoutValues>();
  const options = paymentOptions(store, values.fulfilmentMethod === "pickup");
  const valid = options.some((o) => o.value === values.paymentMethod);
  useEffect(() => {
    if (!valid && options[0]) setFieldValue("paymentMethod", options[0].value, false);
  }, [valid, options, setFieldValue]);
  if (!options.length) return <p className="text-body-md text-error">No payment methods are available right now. Please contact us.</p>;
  return (
    <>
      <RadioCardGroup name="paymentMethod" options={options} columns={2} label="How would you like to pay?" />
      {(values.paymentMethod === "card" || values.paymentMethod === "momo") && (
        <p className="mt-gutter-md text-body-sm text-on-surface-variant">
          You&apos;ll pay on Paystack&apos;s secure page after placing your order. Card and wallet details never touch our servers.
        </p>
      )}
    </>
  );
}

function FulfilmentSection({ store }: { store: StoreInfo | undefined }) {
  const { values } = useFormikContext<CheckoutValues>();
  const zones = store?.deliveryZones ?? [];
  const pickups = store?.pickupLocations ?? [];
  const pickup = values.fulfilmentMethod === "pickup";
  const zone = zones.find((z) => String(z.id) === values.deliveryZone);
  return (
    <div className="flex flex-col gap-gutter-lg">
      {pickups.length > 0 && (
        <RadioCardGroup
          name="fulfilmentMethod"
          label="How do you want to get your order?"
          columns={2}
          options={[
            { value: "delivery", label: "Home delivery", icon: <MdOutlineLocalShipping /> },
            { value: "pickup", label: "Store pickup", icon: <MdOutlineStorefront />, description: "Free" },
          ]}
        />
      )}
      <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
        <TextField name="firstName" label="First name" autoComplete="given-name" />
        <TextField name="lastName" label="Last name" autoComplete="family-name" />
      </div>
      {pickup ? (
        <RadioCardGroup
          name="pickupLocation"
          label="Collect from"
          columns={1}
          options={pickups.map((p) => ({
            value: String(p.id),
            label: p.name,
            description: [p.address, p.openingHours].filter(Boolean).join(" · "),
          }))}
        />
      ) : (
        <>
          {zones.length > 0 && (
            <RadioCardGroup
              name="deliveryZone"
              label="Delivery area"
              columns={1}
              options={zones.map((z) => ({
                value: String(z.id),
                label: z.name,
                description: [z.areas, z.estimatedDays].filter(Boolean).join(" · "),
                aside: formatPrice(z.fee),
              }))}
            />
          )}
          <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <TextField name="street" label="Street address or landmark" autoComplete="street-address" wrapperClassName="sm:col-span-2" />
            <TextField name="city" label="Town / city" autoComplete="address-level2" />
            <TextField name="postalCode" label="Digital address or postcode (optional)" autoComplete="postal-code" />
          </div>
          {zone?.freeOver != null && <p className="text-body-sm text-on-surface-variant">Free delivery to {zone.name} on orders over {formatPrice(zone.freeOver)}.</p>}
        </>
      )}
    </div>
  );
}

/** The order summary, priced by the server as the shopper changes delivery, pickup or the bag. */
function CheckoutSummary({ store, children }: { store: StoreInfo | undefined; children: ReactNode }) {
  const { values } = useFormikContext<CheckoutValues>();
  const items = useAppSelector(selectCartItems);
  const local = useAppSelector(selectCartTotals);
  const promoCode = useAppSelector((s) => s.cart.promoCode);
  const choice = useDebounced(
    useMemo(
      () => ({ fulfilmentMethod: values.fulfilmentMethod, deliveryZone: values.deliveryZone, pickupLocation: values.pickupLocation }),
      [values.fulfilmentMethod, values.deliveryZone, values.pickupLocation],
    ),
    250,
  );
  const ready = choice.fulfilmentMethod === "pickup" ? !!choice.pickupLocation : !!choice.deliveryZone;
  const quote = useQuery({
    queryKey: ["quote", items, promoCode, choice],
    queryFn: () => quoteOrder(items, promoCode, choice),
    enabled: !USE_MOCKS && items.length > 0 && ready,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const zone = store?.deliveryZones.find((z) => String(z.id) === values.deliveryZone);
  const totals = quote.data ?? local;
  const label = values.fulfilmentMethod === "pickup" ? "Store pickup" : zone ? `Delivery · ${zone.name}` : "Delivery";
  return (
    <OrderSummary items={items} totals={totals} shippingLabel={label} taxLabel={store?.taxLabel ?? "Tax"} updating={quote.isFetching}>
      {!ready && values.fulfilmentMethod === "delivery" && <p className="text-body-sm text-on-surface-variant">Choose a delivery area to see the delivery fee.</p>}
      {quote.error && <p className="text-body-sm text-error">{apiErrorMessage(quote.error)}</p>}
      {quote.data?.warnings.map((w) => (
        <p key={w} className="text-body-sm text-warning">
          {w}
        </p>
      ))}
      {children}
      <p className="text-center text-body-sm text-on-surface-variant">
        Not quite right? See our <Link href="/returns" className="underline">returns policy</Link>.
      </p>
    </OrderSummary>
  );
}

/** Shown after an order is placed: confirmation, or a way to finish paying. */
export function OrderPlaced({ order, email, paymentError }: { order: Pick<Order, "reference" | "total" | "paymentMethod" | "paymentStatus" | "fulfilment"> & { warnings?: string[] }; email: string; paymentError?: string }) {
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState(paymentError);
  const online = order.paymentMethod === "card" || order.paymentMethod === "momo";
  const unpaid = online && order.paymentStatus !== "paid";
  const pay = async () => {
    setPaying(true);
    setError(undefined);
    try {
      const { authorizationUrl } = await payOrder(order.reference, email);
      window.location.assign(authorizationUrl);
    } catch (e) {
      setError(apiErrorMessage(e, "We couldn't start the payment. Please try again."));
      setPaying(false);
    }
  };
  return (
    <Container className="flex justify-center py-section">
      <Card padding="xl" className="flex max-w-md flex-col items-center gap-gutter-md text-center">
        <h1 className="font-display text-display-sm">{unpaid ? "Almost done" : "Thank you"}</h1>
        <p className="text-body-md text-on-surface-variant">
          Your order <strong className="font-mono">{order.reference}</strong> {unpaid ? "is saved but not paid yet" : "has been placed"}
          {order.total !== undefined && (
            <>
              {" "}
              · <strong>{formatPrice(order.total)}</strong>
            </>
          )}
          .{" "}
          {!online && (order.fulfilment === "pickup" ? "Pay when you collect it." : "Pay the rider when it arrives.")} We&apos;ve emailed you the details.
        </p>
        {order.warnings?.map((w) => (
          <p key={w} className="text-body-sm text-warning">
            {w}
          </p>
        ))}
        {error && (
          <p role="alert" className="rounded-sm bg-error-container px-3 py-2 text-body-sm text-on-error-container">
            {error}
          </p>
        )}
        {unpaid && (
          <Button onClick={pay} loading={paying} fullWidth>
            Pay {order.total !== undefined ? formatPrice(order.total) : "now"}
          </Button>
        )}
        <div className="flex gap-gutter-sm">
          <Button href={`/track?reference=${order.reference}&email=${encodeURIComponent(email)}`} variant="outline">
            Track order
          </Button>
          <Button href="/" variant="ghost">
            Continue shopping
          </Button>
        </div>
      </Card>
    </Container>
  );
}

export function CheckoutView() {
  const dispatch = useAppDispatch();
  const items = useAppSelector(selectCartItems);
  const totals = useAppSelector(selectCartTotals);
  const user = useAppSelector(selectUser);
  const promoCode = useAppSelector((s) => s.cart.promoCode);
  const store = useStoreInfo();
  const [placed, setPlaced] = useState<{ order: Order; email: string; error?: string } | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  if (placed) return <OrderPlaced order={placed.order} email={placed.email} paymentError={placed.error} />;
  if (redirecting) {
    return (
      <Container className="py-section text-center">
        <p className="text-title-lg">Taking you to secure payment…</p>
      </Container>
    );
  }
  if (store.isLoading) return <Container className="py-section"><Skeleton className="h-96" /></Container>;

  const zones = store.data?.deliveryZones ?? [];
  const initialValues: CheckoutValues = {
    email: user?.email ?? "",
    guestCheckout: !user,
    firstName: "",
    lastName: "",
    fulfilmentMethod: "delivery",
    deliveryZone: zones.length ? "" : "none",
    pickupLocation: store.data?.pickupLocations.length === 1 ? String(store.data.pickupLocations[0].id) : "",
    street: "",
    city: "",
    postalCode: "",
    phone: "",
    paymentMethod: (paymentOptions(store.data, false)[0]?.value ?? "card") as CheckoutValues["paymentMethod"],
  };

  return (
    <Container className="py-section">
      <div className="mb-gutter-xl">
        <FreeShippingProgress subtotal={totals.subtotal - totals.discount} threshold={store.data?.freeShippingThreshold} />
      </div>

      {/* The promo form lives in the summary, so the checkout <form> only wraps the left column; forms can't nest. */}
      <Formik<CheckoutValues>
        initialValues={initialValues}
        // The signed-in user loads after the page; refill the email when it arrives.
        enableReinitialize
        validationSchema={checkoutSchema}
        onSubmit={async (values, { setStatus }) => {
          setStatus(undefined);
          if (!items.length) {
            setStatus({ error: "Your bag is empty." });
            return;
          }
          try {
            const order = await createOrder(values, items, promoCode);
            dispatch(clearCart());
            if (order.payment?.authorizationUrl) {
              setRedirecting(true);
              window.location.assign(order.payment.authorizationUrl);
              return;
            }
            setPlaced({ order, email: values.email, error: order.payment?.error });
          } catch (e) {
            setStatus({ error: apiErrorMessage(e, "We couldn't place your order. Please try again.") });
          }
        }}
      >
        <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
          <Form id={CHECKOUT_FORM_ID} noValidate className="flex flex-col gap-gutter-xl lg:col-span-7">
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
                <TextField name="email" type="email" label="Email address (for your receipt and tracking)" autoComplete="email" />
                <TextField name="phone" type="tel" label="Phone number (for delivery updates)" autoComplete="tel" />
                {!user && <CheckboxField name="guestCheckout" label="Check out as guest. You can create an account afterwards." />}
              </div>
            </FormSection>

            <FormSection step={2} title="Delivery or Pickup">
              <FulfilmentSection store={store.data} />
            </FormSection>

            <FormSection step={3} title="Payment">
              <PaymentSection store={store.data} />
            </FormSection>
          </Form>

          <div className="lg:sticky lg:top-8 lg:col-span-5">
            <CheckoutSummary store={store.data}>
              <FormStatus />
              <SubmitButton form={CHECKOUT_FORM_ID} size="lg" fullWidth disabled={!items.length} className="py-4">
                Place order
              </SubmitButton>
            </CheckoutSummary>
          </div>
        </div>
      </Formik>
    </Container>
  );
}
