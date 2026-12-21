import { describe, expect, it } from "vitest";
import { formatCurrency } from "./format";

describe("formatCurrency", () => {
  it("formats EUR values with two decimal places", () => {
    expect(formatCurrency("0")).toBe("€0.00");
    expect(formatCurrency("-12.34")).toBe("-€12.34");
    expect(formatCurrency("1250")).toBe("€1,250.00");
  });
});
