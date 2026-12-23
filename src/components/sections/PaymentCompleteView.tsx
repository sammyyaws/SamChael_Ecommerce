"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Card, Container, Skeleton } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api";
import { verifyPayment } from "@/services/orders";
import { OrderPlaced } from "./CheckoutView";

/** Paystack sends the shopper here (?reference=PAY-…) after paying. We confirm the payment with the server. */
export function PaymentCompleteView() {
  const params = useSearchParams();
  const reference = params.get("reference") ?? params.get("trxref") ?? "";
  const result = useQuery({
    queryKey: ["payment", reference],
    queryFn: () => verifyPayment(reference),
    enabled: !!reference,
    retry: 1,
    // Mobile Money can take a moment to confirm: check again every few seconds while it's pending.
    refetchInterval: (q) => (q.state.data?.status === "pending" && q.state.dataUpdateCount < 10 ? 3000 : false),
  });

  if (!reference) {
    return (
      <Container className="py-section">
        <Card padding="xl">This page needs a payment reference.</Card>
      </Container>
    );
  }
  if (result.isLoading) {
    return (
      <Container className="flex flex-col items-center gap-gutter-md py-section">
        <p className="text-title-lg">Confirming your payment…</p>
        <Skeleton className="h-40 w-full max-w-md" />
      </Container>
    );
  }
  const data = result.data;
  if (!data) {
    return (
      <Container className="py-section">
        <Card padding="xl">{apiErrorMessage(result.error, "We couldn't check this payment. Please refresh, or contact us with your order reference.")}</Card>
      </Container>
    );
  }
  if (data.status === "pending") {
    return (
      <Container className="py-section text-center">
        <p className="text-title-lg">Waiting for your payment to confirm…</p>
        <p className="mt-gutter-sm text-body-md text-on-surface-variant">If you approved it on your phone, this can take a minute. We&apos;ll email you once it&apos;s through.</p>
      </Container>
    );
  }
  return (
    <OrderPlaced
      order={{
        reference: data.orderReference,
        total: data.total,
        paymentMethod: "momo",
        paymentStatus: data.paymentStatus,
      }}
      email={data.email}
      paymentError={data.status === "success" ? undefined : data.message || "The payment didn't go through. You can try again."}
    />
  );
}
