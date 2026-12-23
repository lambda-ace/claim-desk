import { beforeEach, describe, expect, it } from "vitest";
import i18n from "../i18n";
import { formatCurrency, formatDate, formatDateTime } from "./format";

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

describe("formatCurrency", () => {
  it("formats EUR values with two decimal places", () => {
    expect(formatCurrency("0")).toBe("€0.00");
    expect(formatCurrency("-12.34")).toBe("-€12.34");
    expect(formatCurrency("1250")).toBe("€1,250.00");
  });

  describe("locale-aware formatting", () => {
    it("uses the active locale for dates and date-times", async () => {
      await i18n.changeLanguage("hr");
      const date = new Date("2025-06-15T12:30:00Z");
      expect(formatDate("2025-06-15")).toBe(
        new Intl.DateTimeFormat("hr", {
          year: "numeric",
          month: "short",
          day: "numeric",
        }).format(date),
      );
      expect(formatDateTime("2025-06-15T12:30:00Z")).toBe(
        new Intl.DateTimeFormat("hr", {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(date),
      );
    });
  });
});
