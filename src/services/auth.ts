import { api, mockDelay, USE_MOCKS } from "@/lib/api";
import type { LoginValues, SignupValues } from "@/lib/validation";
import type { User } from "@/types";

export async function login(values: LoginValues): Promise<User> {
  if (USE_MOCKS) {
    await mockDelay(500);
    return { id: "mock-user", email: values.email, fullName: values.email.split("@")[0] };
  }
  return api("/auth/login/", { method: "POST", body: JSON.stringify(values) });
}

export async function signup(values: SignupValues): Promise<User> {
  if (USE_MOCKS) {
    await mockDelay(500);
    return { id: "mock-user", email: values.email, fullName: values.fullName };
  }
  return api("/auth/register/", {
    method: "POST",
    body: JSON.stringify({
      full_name: values.fullName,
      email: values.email,
      password: values.password,
      marketing_opt_in: values.marketingOptIn,
    }),
  });
}

export async function logout(): Promise<void> {
  if (USE_MOCKS) return;
  await api("/auth/logout/", { method: "POST" });
}

/** The signed-in user from the session cookie, or null. */
export async function getMe(): Promise<User | null> {
  if (USE_MOCKS) return null;
  try {
    return await api<User>("/auth/me/");
  } catch {
    return null;
  }
}
