import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { ar } from "./locales/ar";
import { en } from "./locales/en";
import { hr } from "./locales/hr";

export const supportedLanguages = ["en", "ar", "hr"] as const;
export type SupportedLanguage = (typeof supportedLanguages)[number];

export const languageNames: Record<SupportedLanguage, string> = {
  en: "English",
  ar: "العربية",
  hr: "Hrvatski",
};

export function isSupportedLanguage(
  value: string | null,
): value is SupportedLanguage {
  return supportedLanguages.some((language) => language === value);
}

function applyDocumentLanguage(language: string) {
  const normalized = isSupportedLanguage(language) ? language : "en";
  document.documentElement.lang = normalized;
  document.documentElement.dir = normalized === "ar" ? "rtl" : "ltr";
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
    hr: { translation: hr },
  },
  lng:
    typeof window === "undefined"
      ? "en"
      : localStorage.getItem("claim-desk-language") ?? "en",
  fallbackLng: "en",
  supportedLngs: [...supportedLanguages],
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

i18n.on("languageChanged", (language) => {
  applyDocumentLanguage(language);
  if (typeof window !== "undefined") {
    localStorage.setItem("claim-desk-language", language);
  }
});

applyDocumentLanguage(i18n.language);

export default i18n;
