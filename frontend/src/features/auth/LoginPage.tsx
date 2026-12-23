import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/useAuth";
import { PreferenceSelectors } from "../../components/ui/PreferenceSelectors";
import { getDemoStatus } from "../../services/api";
import { getErrorMessage } from "../../utils/format";

export function LoginPage() {
  const { t } = useTranslation();
  const { login, loginDemo, initializationError } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoStatusLoading, setDemoStatusLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadDemoStatus() {
      try {
        const status = await getDemoStatus();
        if (!cancelled) setDemoEnabled(status.enabled);
      } catch {
        if (!cancelled) setDemoEnabled(false);
      } finally {
        if (!cancelled) setDemoStatusLoading(false);
      }
    }
    void loadDemoStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSubmitting(true);
    setError(null);

    try {
      await login({
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
      });
    } catch (loginError) {
      setError(getErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    if (demoSubmitting) return;
    setDemoSubmitting(true);
    setError(null);
    try {
      await loginDemo();
    } catch (demoError) {
      setError(getErrorMessage(demoError));
    } finally {
      setDemoSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-preferences">
        <PreferenceSelectors />
      </div>
      <section className="auth-card" aria-labelledby="login-title">
        <div className="brand auth-brand">
          <div className="brand-mark">CD</div>
          <div>
            <strong>ClaimDesk</strong>
            <span>{t("common.claimsManagement")}</span>
          </div>
        </div>
        <h1 id="login-title">{t("auth.loginTitle")}</h1>
        <p>{t("auth.loginDescription")}</p>
        {(error || initializationError) && (
          <div className="alert error-alert" role="alert">
            {error ?? initializationError}
          </div>
        )}
        <form onSubmit={(event) => void handleSubmit(event)}>
          <label className="field">
            <span>{t("auth.email")}</span>
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label className="field">
            <span>{t("auth.password")}</span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button
            type="submit"
            className="primary-button auth-submit"
            disabled={submitting}
          >
            {submitting ? t("auth.signingIn") : t("auth.signIn")}
          </button>
        </form>
        {!demoStatusLoading && demoEnabled && (
          <div className="demo-access">
            <span>{t("auth.demoDescription")}</span>
            <button
              type="button"
              className="secondary-button demo-button"
              disabled={demoSubmitting}
              onClick={() => void handleDemoLogin()}
            >
              {demoSubmitting ? t("auth.openingDemo") : t("auth.exploreDemo")}
            </button>
            <small>{t("auth.demoAccess")}</small>
          </div>
        )}
      </section>
    </main>
  );
}
