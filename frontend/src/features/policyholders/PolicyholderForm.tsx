import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/ui/Icon";
import { createPolicyholder } from "../../services/api";
import { getErrorMessage } from "../../utils/format";

interface PolicyholderFormProps {
  onCancel: () => void;
  onCreated: () => void;
}

export function PolicyholderForm({
  onCancel,
  onCreated,
}: PolicyholderFormProps) {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();

    setSubmitting(true);
    setError(null);

    try {
      await createPolicyholder({
        full_name: String(formData.get("full_name") ?? "").trim(),
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
      });
      form.reset();
      onCreated();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="policyholder-form-title">
      <div className="form-panel-header">
        <div>
          <h2 id="policyholder-form-title">
            {t("policyholders.formTitle")}
          </h2>
          <p>{t("policyholders.formDescription")}</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t("policyholders.closeForm")}
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      <form onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-grid">
          <label className="field field-wide">
            <span>{t("policyholders.fullName")}</span>
            <input
              name="full_name"
              required
              maxLength={200}
              autoComplete="name"
            />
          </label>
          <label className="field">
            <span>{t("policyholders.email")}</span>
            <input
              name="email"
              type="email"
              maxLength={320}
              autoComplete="email"
            />
          </label>
          <label className="field">
            <span>{t("policyholders.phone")}</span>
            <input name="phone" maxLength={30} autoComplete="tel" />
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="primary-button" disabled={submitting}>
            {submitting
              ? t("common.saving")
              : t("policyholders.createPolicyholder")}
          </button>
        </div>
      </form>
    </section>
  );
}
