"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { MdLockOutline, MdMailOutline } from "react-icons/md";
import { Button, Card, Divider } from "@/components/ui";
import { AppForm, CheckboxField, FormStatus, SubmitButton, TextField } from "@/components/forms";
import { apiErrorMessage } from "@/lib/api";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  type ForgotPasswordValues,
  type LoginValues,
  type ResetPasswordValues,
  type SignupValues,
} from "@/lib/validation";
import * as authService from "@/services/auth";
import { useAppDispatch } from "@/store/hooks";
import { setUser } from "@/store/slices/authSlice";

/* ---------- AuthCard: shared shell for sign in / sign up / reset ---------- */
export interface AuthCardProps {
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}
export function AuthCard({ eyebrow, title, description, children, footer }: AuthCardProps) {
  return (
    <Card padding="xl" className="flex w-full max-w-md flex-col gap-gutter-lg">
      <div className="text-center">
        <span className="font-mono text-mono-sm uppercase tracking-widest text-secondary">{eyebrow}</span>
        <h1 className="mt-gutter-xs font-display text-display-sm md:text-display-md">{title}</h1>
        {description && <p className="mt-gutter-xs text-body-md text-on-surface-variant">{description}</p>}
      </div>
      {children}
      {footer && (
        <p className="border-t border-outline-variant pt-gutter-sm text-center text-body-md text-on-surface-variant">{footer}</p>
      )}
    </Card>
  );
}

/* ---------- SocialAuthButtons ---------- */
export function SocialAuthButtons({ providers = ["Google", "Apple"] }: { providers?: string[] }) {
  return (
    <>
      <Divider label="Or continue with" />
      <div className="grid grid-cols-2 gap-gutter-sm">
        {providers.map((p) => (
          // TODO: wire to OAuth once the backend supports it.
          <Button key={p} variant="outline" title="Coming soon">
            {p}
          </Button>
        ))}
      </div>
    </>
  );
}


function useAuthSuccess() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const next = useSearchParams().get("next");
  return (user: Parameters<typeof setUser>[0]) => {
    dispatch(setUser(user));
    router.push(next?.startsWith("/") && !next.startsWith("//") ? next : user?.isStaff ? "/admin" : "/");
  };
}

/* ---------- LoginForm ---------- */
export function LoginForm() {
  const onSuccess = useAuthSuccess();
  const mutation = useMutation({ mutationFn: authService.login, onSuccess });
  return (
    <AppForm<LoginValues>
      initialValues={{ email: "", password: "" }}
      validationSchema={loginSchema}
      onSubmit={async (values, { setStatus }) => {
        setStatus(undefined);
        try {
          await mutation.mutateAsync(values);
        } catch (e) {
          setStatus({ error: apiErrorMessage(e, "Email or password is incorrect.") });
        }
      }}
    >
      <FormStatus />
      <TextField name="email" type="email" label="Email address" placeholder="you@example.com" inputMode="email" autoComplete="email" leftIcon={<MdMailOutline />} />
      <TextField
        name="password"
        type="password"
        label="Password"
        placeholder="Enter your password"
        autoComplete="current-password"
        leftIcon={<MdLockOutline />}
        labelAction={
          <Link href="/reset-password" className="text-label-md text-secondary hover:underline">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton size="lg" fullWidth className="mt-gutter-xs">
        Sign In to Account
      </SubmitButton>
    </AppForm>
  );
}

/* ---------- SignupForm ---------- */
export function SignupForm() {
  const onSuccess = useAuthSuccess();
  const mutation = useMutation({ mutationFn: authService.signup, onSuccess });
  return (
    <AppForm<SignupValues>
      initialValues={{ fullName: "", email: "", password: "", marketingOptIn: true }}
      validationSchema={signupSchema}
      onSubmit={async (values, { setStatus }) => {
        setStatus(undefined);
        try {
          await mutation.mutateAsync(values);
        } catch (e) {
          setStatus({ error: apiErrorMessage(e, "We couldn't create your account. Please try again.") });
        }
      }}
    >
      <FormStatus />
      <TextField name="fullName" label="Full name" placeholder="Your full name" autoComplete="name" />
      <TextField name="email" type="email" label="Email address" placeholder="you@example.com" inputMode="email" autoComplete="email" leftIcon={<MdMailOutline />} />
      <TextField
        name="password"
        type="password"
        label="Create password"
        placeholder="At least 8 characters"
        autoComplete="new-password"
        leftIcon={<MdLockOutline />}
        hint="Use 8+ characters with a letter and a number."
      />
      <CheckboxField name="marketingOptIn" label="Receive early invitations to new wig collections, bundle savings, and styling guides." />
      <SubmitButton size="lg" fullWidth className="mt-gutter-xs">
        Create Account
      </SubmitButton>
    </AppForm>
  );
}

/* ---------- ForgotPasswordForm ---------- */
export function ForgotPasswordForm() {
  return (
    <AppForm<ForgotPasswordValues>
      initialValues={{ email: "" }}
      validationSchema={forgotPasswordSchema}
      onSubmit={async ({ email }, { setStatus }) => {
        setStatus(undefined);
        try {
          const { detail } = await authService.requestPasswordReset(email);
          setStatus({ success: detail });
        } catch (e) {
          setStatus({ error: apiErrorMessage(e) });
        }
      }}
    >
      <FormStatus />
      <TextField name="email" type="email" label="Email address" placeholder="you@example.com" inputMode="email" autoComplete="email" leftIcon={<MdMailOutline />} />
      <SubmitButton size="lg" fullWidth className="mt-gutter-xs">
        Send Reset Link
      </SubmitButton>
    </AppForm>
  );
}

/* ---------- ResetPasswordForm ---------- */
export function ResetPasswordForm({ uid, token }: { uid: string; token: string }) {
  const router = useRouter();
  return (
    <AppForm<ResetPasswordValues>
      initialValues={{ password: "", confirmPassword: "" }}
      validationSchema={resetPasswordSchema}
      onSubmit={async ({ password }, { setStatus, setFieldError }) => {
        setStatus(undefined);
        try {
          await authService.confirmPasswordReset(uid, token, password);
          router.push("/login?reset=1");
        } catch (e) {
          const message = apiErrorMessage(e, "We couldn't reset your password. Please try again.");
          if (message.toLowerCase().includes("link")) setStatus({ error: message });
          else setFieldError("password", message);
        }
      }}
    >
      <FormStatus />
      <TextField name="password" type="password" label="New password" placeholder="At least 8 characters" autoComplete="new-password" leftIcon={<MdLockOutline />} />
      <TextField name="confirmPassword" type="password" label="Confirm new password" autoComplete="new-password" leftIcon={<MdLockOutline />} />
      <SubmitButton size="lg" fullWidth className="mt-gutter-xs">
        Set New Password
      </SubmitButton>
    </AppForm>
  );
}

/* ---------- ResetNotice: shown on sign in after a successful reset ---------- */
export function ResetNotice() {
  const reset = useSearchParams().get("reset");
  if (!reset) return null;
  return (
    <p role="status" className="rounded-sm bg-surface-container-low px-3 py-2 text-body-sm text-success">
      Your password has been reset. Sign in with your new password.
    </p>
  );
}
