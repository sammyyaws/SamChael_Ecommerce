import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard, SignupForm } from "@/components/auth";

export const metadata: Metadata = { title: "Create Account" };

export default function SignupPage() {
  return (
    <AuthCard
      eyebrow="Private Membership"
      title="Create Your Account"
      description="Unlock early access to limited HD lace drops, shareable wishlists, and effortless returns."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-label-md text-primary underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <Suspense>
        <SignupForm />
      </Suspense>
    </AuthCard>
  );
}
