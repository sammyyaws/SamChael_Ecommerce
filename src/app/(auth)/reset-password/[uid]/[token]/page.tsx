import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard, ResetPasswordForm } from "@/components/auth";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Set a New Password", robots: { index: false } };

async function Form({ params }: { params: PageProps<"/reset-password/[uid]/[token]">["params"] }) {
  const { uid, token } = await params;
  return <ResetPasswordForm uid={uid} token={token} />;
}

export default function ResetPasswordPage({ params }: PageProps<"/reset-password/[uid]/[token]">) {
  return (
    <AuthCard
      eyebrow="Account Help"
      title="Set a New Password"
      description="Choose a new password for your account. The link in your email works once."
      footer={
        <>
          Link expired?{" "}
          <Link href="/reset-password" className="text-label-md text-primary underline underline-offset-4">
            Request a new one
          </Link>
        </>
      }
    >
      <Suspense fallback={<Skeleton className="h-44" />}>
        <Form params={params} />
      </Suspense>
    </AuthCard>
  );
}
