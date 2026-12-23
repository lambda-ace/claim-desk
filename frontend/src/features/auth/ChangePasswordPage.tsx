import { useState, type FormEvent } from "react";
import { useAuth } from "../../auth/useAuth";
import { getErrorMessage } from "../../utils/format";

export function ChangePasswordPage() {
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
        <h1 id="password-title">Change your temporary password</h1>
        <p>Use a passphrase of at least 15 characters.</p>
        {error && (
          <div className="alert error-alert" role="alert">
            {error}
          </div>
        )}
        <form onSubmit={(event) => void handleSubmit(event)}>
          <label className="field">
            <span>New password</span>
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
            <span>Confirm password</span>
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
            {submitting ? "Changing…" : "Change password"}
          </button>
        </form>
      </section>
    </main>
  );
}
