import { describe, expect, it } from "vitest";
import { cartItemKey, cn, formatPrice, roundMoney } from "@/lib/utils";

describe("utils", () => {
  it("joins class names and skips empty ones", () => {
    expect(cn("a", false, null, "b", undefined, 0, "c")).toBe("a b c");
  });

  it("rounds money to cents", () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it("formats prices in the store currency", () => {
    expect(formatPrice(1234.5)).toBe("$1,234.50");
  });

  it("builds the same cart key whatever order the options come in", () => {
    expect(cartItemKey("7", { b: "2", a: "1" })).toBe(cartItemKey("7", { a: "1", b: "2" }));
    expect(cartItemKey("7")).toBe("7");
  });
});
