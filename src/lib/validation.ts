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
  fulfilmentMethod: Yup.mixed<"delivery" | "pickup">().oneOf(["delivery", "pickup"]).required(),
  /** Zone id, or "none" when the store has no delivery zones set up. */
  deliveryZone: Yup.string().default("").when("fulfilmentMethod", {
    is: "delivery",
    then: (s) => s.required("Choose your delivery area"),
  }),
  pickupLocation: Yup.string().default("").when("fulfilmentMethod", {
    is: "pickup",
    then: (s) => s.required("Choose where you'll collect your order"),
  }),
  street: Yup.string().trim().default("").when("fulfilmentMethod", { is: "delivery", then: (s) => s.required("Street address is required") }),
  city: Yup.string().trim().default("").when("fulfilmentMethod", { is: "delivery", then: (s) => s.required("City is required") }),
  postalCode: Yup.string().trim().default(""),
  phone: Yup.string()
    .trim()
    .matches(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number")
    .required("Phone number is required"),
  paymentMethod: Yup.mixed<"card" | "momo" | "cash_delivery" | "cash_pickup">()
    .oneOf(["card", "momo", "cash_delivery", "cash_pickup"], "Choose a payment method")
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

export const trackSchema = Yup.object({
  reference: Yup.string().trim().required("Enter your order reference"),
  email,
});
export type TrackValues = Yup.InferType<typeof trackSchema>;

export const contactSchema = Yup.object({
  name: Yup.string().trim().required("Tell us your name"),
  email,
  phone: Yup.string().trim().default(""),
  orderReference: Yup.string().trim().default(""),
  category: Yup.string().required(),
  subject: Yup.string().trim().max(160).required("Add a subject"),
  message: Yup.string().trim().min(10, "Tell us a little more").max(5000).required("Write your message"),
});
export type ContactFormValues = Yup.InferType<typeof contactSchema>;

export const reviewSchema = Yup.object({
  rating: Yup.number().min(1, "Choose a rating").max(5).required("Choose a rating"),
  body: Yup.string().trim().min(10, "Tell others a little more").max(2000).required("Write your review"),
  variant: Yup.string().trim().max(80).default(""),
});
export type ReviewValues = Yup.InferType<typeof reviewSchema>;
