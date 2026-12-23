import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../auth/useAuth";
import { getDemoStatus } from "../../services/api";
import { getErrorMessage } from "../../utils/format";

export function LoginPage() {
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
        {!demoStatusLoading && demoEnabled && (
          <div className="demo-access">
            <span>Or explore the fictional dataset</span>
            <button
              type="button"
              className="secondary-button demo-button"
              disabled={demoSubmitting}
              onClick={() => void handleDemoLogin()}
            >
              {demoSubmitting ? "Opening demo…" : "Explore Demo"}
            </button>
            <small>Read-only guest access for 30 minutes.</small>
          </div>
        )}
      </section>
    </main>
  );
}
