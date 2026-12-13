import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard, LoginForm, ResetNotice, SocialAuthButtons } from "@/components/auth";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = { title: "Sign In" };

export default function LoginPage() {
  return (
    <AuthCard
      eyebrow="Client Access"
      title="Welcome Back"
      description="Sign in to view your saved wigs, jewelry wishlist, and live shipment tracking."
      footer={
        <>
          New to {siteConfig.name}?{" "}
          <Link href="/signup" className="text-label-md text-primary underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense>
        <ResetNotice />
        <LoginForm />
      </Suspense>
      <SocialAuthButtons />
    </AuthCard>
  );
}
