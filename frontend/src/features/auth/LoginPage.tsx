import { useState, type FormEvent } from "react";
import { useAuth } from "../../auth/useAuth";
import { getErrorMessage } from "../../utils/format";

export function LoginPage() {
  const { login, initializationError } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="brand auth-brand">
          <div className="brand-mark">CD</div>
          <div>
            <strong>ClaimDesk</strong>
            <span>Claims management</span>
          </div>
        </div>
        <h1 id="login-title">Sign in to ClaimDesk</h1>
        <p>Use your administrator-provided account.</p>
        {(error || initializationError) && (
          <div className="alert error-alert" role="alert">
            {error ?? initializationError}
          </div>
        )}
        <form onSubmit={(event) => void handleSubmit(event)}>
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label className="field">
            <span>Password</span>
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
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
