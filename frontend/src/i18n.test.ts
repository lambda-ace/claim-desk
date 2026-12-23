import { beforeEach, describe, expect, it } from "vitest";
import i18n from "./i18n";

describe("internationalization", () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage("en");
  });

  it("defaults to English and persists language changes", async () => {
    expect(i18n.language).toBe("en");
    await i18n.changeLanguage("hr");
    expect(i18n.language).toBe("hr");
    expect(localStorage.getItem("claim-desk-language")).toBe("hr");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("activates RTL for Arabic", async () => {
    await i18n.changeLanguage("ar");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("falls back to English for a missing locale key", async () => {
    i18n.addResource(
      "en",
      "translation",
      "common.englishFallback",
      "English fallback",
      { silent: true },
    );
    await i18n.changeLanguage("ar");
    expect(i18n.t("common.englishFallback")).toBe("English fallback");
  });
});
