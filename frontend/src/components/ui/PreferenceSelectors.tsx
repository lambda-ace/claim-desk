import { useTranslation } from "react-i18next";
import i18n, {
  isSupportedLanguage,
  languageNames,
  supportedLanguages,
} from "../../i18n";
import { useTheme } from "../../theme/useTheme";
import type { ThemePreference } from "../../theme/theme-context";

export function PreferenceSelectors() {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();
  const language = isSupportedLanguage(i18n.language)
    ? i18n.language
    : "en";

  function changeLanguage(value: string) {
    if (isSupportedLanguage(value)) {
      void i18n.changeLanguage(value);
    }
  }

  return (
    <div className="preference-selectors">
      <label>
        <span>{t("preferences.theme")}</span>
        <select
          value={preference}
          onChange={(event) =>
            setPreference(event.target.value as ThemePreference)
          }
        >
          <option value="light">{t("preferences.light")}</option>
          <option value="dark">{t("preferences.dark")}</option>
          <option value="system">{t("preferences.system")}</option>
        </select>
      </label>
      <label>
        <span>{t("preferences.language")}</span>
        <select
          value={language}
          onChange={(event) => changeLanguage(event.target.value)}
        >
          {supportedLanguages.map((supportedLanguage) => (
            <option
              key={supportedLanguage}
              value={supportedLanguage}
            >
              {languageNames[supportedLanguage]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
