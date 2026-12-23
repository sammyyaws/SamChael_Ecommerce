import { describe, expect, it } from "vitest";
import { checkoutSchema, contactSchema, resetPasswordSchema, signupSchema, trackSchema } from "@/lib/validation";

const base = {
  email: "ama@example.com",
  firstName: "Ama",
  lastName: "Owusu",
  phone: "+233 24 555 1212",
  paymentMethod: "cash_delivery",
};

const errorsOf = async (schema: { validate: (v: unknown, o: object) => Promise<unknown> }, value: unknown) => {
  try {
    await schema.validate(value, { abortEarly: false });
    return [];
  } catch (e) {
    return (e as { inner: { path: string }[] }).inner.map((i) => i.path);
  }
};

describe("checkout form", () => {
  it("needs an address and delivery area for delivery", async () => {
    const errors = await errorsOf(checkoutSchema, { ...base, fulfilmentMethod: "delivery" });
    expect(errors).toEqual(expect.arrayContaining(["street", "city", "deliveryZone"]));
    expect(errors).not.toContain("pickupLocation");
  });

  it("needs only a pickup point for store pickup", async () => {
    const errors = await errorsOf(checkoutSchema, { ...base, fulfilmentMethod: "pickup", paymentMethod: "cash_pickup" });
    expect(errors).toEqual(["pickupLocation"]);
    expect(await errorsOf(checkoutSchema, { ...base, fulfilmentMethod: "pickup", pickupLocation: "1", paymentMethod: "cash_pickup" })).toEqual([]);
  });

  it("accepts a complete delivery order", async () => {
    const ok = { ...base, fulfilmentMethod: "delivery", deliveryZone: "2", street: "14 Adum Rd", city: "Kumasi" };
    expect(await errorsOf(checkoutSchema, ok)).toEqual([]);
  });

  it("rejects a bad phone number and unknown payment method", async () => {
    const errors = await errorsOf(checkoutSchema, { ...base, fulfilmentMethod: "pickup", pickupLocation: "1", phone: "abc", paymentMethod: "bitcoin" });
    expect(errors).toEqual(expect.arrayContaining(["phone", "paymentMethod"]));
  });
});

describe("account forms", () => {
  it("requires a password with letters and numbers", async () => {
    expect(await errorsOf(signupSchema, { fullName: "Ama Owusu", email: "ama@example.com", password: "password" })).toContain("password");
    expect(await errorsOf(signupSchema, { fullName: "Ama Owusu", email: "ama@example.com", password: "Shopper2026" })).toEqual([]);
  });

  it("checks that the new passwords match", async () => {
    const errors = await errorsOf(resetPasswordSchema, { password: "Shopper2026", confirmPassword: "Shopper2027" });
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe("other forms", () => {
  it("track needs an order reference and email", async () => {
    expect((await errorsOf(trackSchema, {})).length).toBeGreaterThanOrEqual(2);
  });

  it("contact needs a name, email, subject and message", async () => {
    const errors = await errorsOf(contactSchema, {});
    expect(errors).toEqual(expect.arrayContaining(["name", "email", "subject", "message"]));
  });
});
