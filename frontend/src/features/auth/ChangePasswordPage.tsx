import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/useAuth";
import { getErrorMessage } from "../../utils/format";

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const { changePassword } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSubmitting(true);
    setError(null);

    try {
      await changePassword({
        new_password: String(formData.get("new_password") ?? ""),
        confirm_password: String(formData.get("confirm_password") ?? ""),
      });
    } catch (changeError) {
      setError(getErrorMessage(changeError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="password-title">
        <h1 id="password-title">{t("auth.changePasswordTitle")}</h1>
        <p>{t("auth.changePasswordDescription")}</p>
        {error && (
          <div className="alert error-alert" role="alert">
            {error}
          </div>
        )}
        <form onSubmit={(event) => void handleSubmit(event)}>
          <label className="field">
            <span>{t("auth.newPassword")}</span>
            <input
              name="new_password"
              type="password"
              minLength={15}
              maxLength={128}
              required
              autoComplete="new-password"
            />
          </label>
          <label className="field">
            <span>{t("auth.confirmPassword")}</span>
            <input
              name="confirm_password"
              type="password"
              minLength={15}
              maxLength={128}
              required
              autoComplete="new-password"
            />
          </label>
          <button
            type="submit"
            className="primary-button auth-submit"
            disabled={submitting}
          >
            {submitting
              ? t("auth.changingPassword")
              : t("auth.changePassword")}
          </button>
        </form>
      </section>
    </main>
  );
}
