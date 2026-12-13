import * as Yup from "yup";

const email = Yup.string().trim().email("Enter a valid email address").required("Email is required");

export const loginSchema = Yup.object({
  email,
  password: Yup.string().required("Password is required"),
});
export type LoginValues = Yup.InferType<typeof loginSchema>;

const newPassword = Yup.string()
  .min(8, "Use at least 8 characters")
  .matches(/[A-Za-z]/, "Include at least one letter")
  .matches(/\d/, "Include at least one number")
  .required("Password is required");

export const signupSchema = Yup.object({
  fullName: Yup.string().trim().min(2, "Enter your full name").required("Full name is required"),
  email,
  password: newPassword,
  marketingOptIn: Yup.boolean().default(true),
});
export type SignupValues = Yup.InferType<typeof signupSchema>;

export const checkoutSchema = Yup.object({
  email,
  guestCheckout: Yup.boolean().default(true),
  firstName: Yup.string().trim().required("First name is required"),
  lastName: Yup.string().trim().required("Last name is required"),
  street: Yup.string().trim().required("Street address is required"),
  city: Yup.string().trim().required("City is required"),
  postalCode: Yup.string().trim().required("Postal code is required"),
  phone: Yup.string()
    .trim()
    .matches(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number")
    .required("Phone number is required"),
  paymentMethod: Yup.mixed<"card" | "momo" | "bnpl">()
    .oneOf(["card", "momo", "bnpl"])
    .required("Choose a payment method"),
});
export type CheckoutValues = Yup.InferType<typeof checkoutSchema>;

export const newsletterSchema = Yup.object({ email });
export type NewsletterValues = Yup.InferType<typeof newsletterSchema>;

export const promoSchema = Yup.object({
  code: Yup.string().trim().required("Enter a code"),
});
export type PromoValues = Yup.InferType<typeof promoSchema>;

export const forgotPasswordSchema = Yup.object({ email });
export type ForgotPasswordValues = Yup.InferType<typeof forgotPasswordSchema>;

export const resetPasswordSchema = Yup.object({
  password: newPassword,
  confirmPassword: Yup.string()
    .oneOf([Yup.ref("password")], "Passwords don't match")
    .required("Confirm your new password"),
});
export type ResetPasswordValues = Yup.InferType<typeof resetPasswordSchema>;
